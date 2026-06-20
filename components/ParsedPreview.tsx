"use client";

import { useState } from "react";
import { Pencil, Check, X } from "lucide-react";

interface ParsedPreviewProps {
  text: string;
  onTextChange: (text: string) => void;
}

export default function ParsedPreview({ text, onTextChange }: ParsedPreviewProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);

  const handleSave = () => {
    onTextChange(draft);
    setEditing(false);
  };

  const handleCancel = () => {
    setDraft(text);
    setEditing(false);
  };

  return (
    <div className="glass rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-medium text-gray-300">Extracted Resume Text</h4>
        {!editing ? (
          <button
            onClick={() => { setDraft(text); setEditing(true); }}
            className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
          >
            <Pencil className="w-3 h-3" /> Edit
          </button>
        ) : (
          <div className="flex gap-2">
            <button onClick={handleSave} className="text-xs text-green-400 hover:text-green-300 flex items-center gap-1">
              <Check className="w-3 h-3" /> Save
            </button>
            <button onClick={handleCancel} className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1">
              <X className="w-3 h-3" /> Cancel
            </button>
          </div>
        )}
      </div>
      {editing ? (
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="w-full h-64 bg-black/30 rounded-lg p-3 text-sm text-gray-300 font-mono resize-none border border-gray-700 focus:border-indigo-500 focus:outline-none"
        />
      ) : (
        <pre className="text-xs text-gray-400 whitespace-pre-wrap max-h-64 overflow-y-auto font-mono">
          {text || "No text extracted yet."}
        </pre>
      )}
    </div>
  );
}
