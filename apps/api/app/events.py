"""In-process async SSE event bus for real-time LangGraph node progress."""

import asyncio
import contextlib
import json
from collections import defaultdict
from collections.abc import AsyncIterator
from typing import Any


class SessionEventBus:
    def __init__(self) -> None:
        self._subscribers: dict[str, set[asyncio.Queue[dict[str, Any]]]] = defaultdict(set)

    async def publish(self, session_id: str, event: str, data: dict[str, Any]) -> None:
        payload = {"event": event, "data": json.dumps(data, default=str)}
        for queue in list(self._subscribers.get(session_id, set())):
            with contextlib.suppress(asyncio.QueueFull):
                queue.put_nowait(payload)

    async def subscribe(self, session_id: str) -> AsyncIterator[dict[str, Any]]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=100)
        self._subscribers[session_id].add(queue)
        try:
            while True:
                item = await queue.get()
                yield item
        finally:
            self._subscribers[session_id].discard(queue)
            if not self._subscribers[session_id]:
                self._subscribers.pop(session_id, None)


event_bus = SessionEventBus()
