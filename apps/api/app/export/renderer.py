"""Render tailored CV (honoring per-bullet Accept/Reject/Edit decisions) to ATS PDF & Markdown."""

import re
from pathlib import Path
from typing import Any

from jinja2 import Environment, FileSystemLoader, select_autoescape
from markupsafe import Markup, escape

from app.schemas.session import BulletDecisionUpdate, LayoutSettings, TemplateId
from app.schemas.tailoring import TailoredCV

_TEMPLATES_DIR = Path(__file__).resolve().parent / "templates"

_LTR_RUN_RE = re.compile(
    r"(?:https?://[^\s,،؛]+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\+?\d[\d\s().-]{5,}\d"
    r"|[A-Za-z0-9](?:[A-Za-z0-9_+.#/:%-]*[A-Za-z0-9+#%])?"
    r"(?:\s+[A-Za-z0-9](?:[A-Za-z0-9_+.#/:%-]*[A-Za-z0-9+#%])?)*)"
)

_SECTION_LABELS: dict[str, dict[str, str]] = {
    "ltr": {
        "summary": "Summary",
        "experience": "Experience",
        "projects": "Projects",
        "projects_modern": "Selected Projects",
        "skills": "Skills",
        "skills_modern": "Core Skills",
        "education": "Education",
        "certifications": "Certifications",
        "gpa": "GPA",
    },
    "rtl": {
        "summary": "الملخص المهني",
        "experience": "الخبرات العملية",
        "projects": "المشاريع",
        "projects_modern": "أبرز المشاريع",
        "skills": "المهارات",
        "skills_modern": "المهارات الأساسية",
        "education": "التعليم",
        "certifications": "الشهادات",
        "gpa": "المعدل التراكمي",
    },
}


def isolate_ltr_runs(text: str, direction: str = "ltr") -> Markup:
    """In RTL documents, wrap embedded Latin/numeric/URL/phone runs in <bdi dir="ltr"> safely."""
    if not text:
        return Markup("")
    if direction != "rtl":
        return escape(text)
    out: list[str] = []
    pos = 0
    for match in _LTR_RUN_RE.finditer(text):
        start, end = match.span()
        if start > pos:
            out.append(str(escape(text[pos:start])))
        out.append(f'<bdi dir="ltr">{escape(match.group(0))}</bdi>')
        pos = end
    if pos < len(text):
        out.append(str(escape(text[pos:])))
    return Markup("".join(out))


_ENV = Environment(
    loader=FileSystemLoader(str(_TEMPLATES_DIR)),
    autoescape=select_autoescape(["html"]),
)
_ENV.filters["bidi"] = isolate_ltr_runs

_MARGIN_MAP = {"narrow": "11mm", "normal": "15mm", "wide": "19mm"}
_DENSITY_MAP = {
    "compact": {"line_height": "1.28", "section_gap": "8pt"},
    "normal": {"line_height": "1.38", "section_gap": "11pt"},
    "relaxed": {"line_height": "1.5", "section_gap": "14pt"},
}


def resolve_bullet_text(
    bullet_id: str,
    original: str,
    proposed: str,
    decisions: dict[str, BulletDecisionUpdate],
) -> str:
    """Strictly respect user's per-bullet Accept / Reject / Edit choice."""
    upd = decisions.get(bullet_id)
    if upd is None:
        return proposed
    if upd.decision == "rejected":
        return original
    if upd.decision == "edited" and upd.edited_text and upd.edited_text.strip():
        return upd.edited_text.strip()
    return proposed


def _compact_url(raw: str) -> str:
    return re.sub(r"^https?://(www\.)?", "", raw.strip(), flags=re.IGNORECASE).rstrip("/")


def _build_render_context(
    tailored: TailoredCV,
    layout: LayoutSettings,
    decisions: dict[str, BulletDecisionUpdate],
    direction: str = "ltr",
) -> dict[str, Any]:
    profile = tailored.profile
    rewrites_by_id = {b.id: b for b in tailored.bullet_rewrites}

    summary_text = resolve_bullet_text(
        "__summary__", tailored.summary_original, tailored.summary_proposed, decisions
    )

    exp_entries = []
    for exp in profile.experience:
        bullets = []
        for b in exp.bullets:
            rw = rewrites_by_id.get(b.id)
            if rw is not None:
                bullets.append(resolve_bullet_text(b.id, rw.original, rw.proposed, decisions))
            else:
                bullets.append(b.text)
        exp_entries.append(
            {
                "company": exp.company,
                "title": exp.title,
                "location": exp.location,
                "start_date": exp.start_date,
                "end_date": exp.end_date,
                "bullets": bullets,
            }
        )

    proj_entries = []
    for proj in profile.projects:
        bullets = []
        for b in proj.bullets:
            rw = rewrites_by_id.get(b.id)
            if rw is not None:
                bullets.append(resolve_bullet_text(b.id, rw.original, rw.proposed, decisions))
            else:
                bullets.append(b.text)
        proj_entries.append(
            {
                "name": proj.name,
                "url": _compact_url(proj.url) if proj.url else "",
                "description": proj.description,
                "technologies": proj.technologies,
                "bullets": bullets,
            }
        )

    raw_contact_items: list[tuple[str, bool]] = [
        (profile.contact.email, True),
        (profile.contact.phone, True),
        (profile.contact.location, False),
        (_compact_url(profile.contact.linkedin) if profile.contact.linkedin else "", True),
        (_compact_url(profile.contact.github) if profile.contact.github else "", True),
        (_compact_url(profile.contact.portfolio) if profile.contact.portfolio else "", True),
    ]
    contact_items: list[dict[str, Any]] = [
        {"text": text.strip(), "ltr": is_ltr}
        for text, is_ltr in raw_contact_items
        if text and text.strip()
    ]
    contact_line = " · ".join(str(item["text"]) for item in contact_items)
    density = _DENSITY_MAP[layout.density]
    css = (_TEMPLATES_DIR / "base_ats.css").read_text(encoding="utf-8")
    dir_key = "rtl" if direction == "rtl" else "ltr"

    return {
        "profile": profile,
        "summary_text": summary_text,
        "experience_entries": exp_entries,
        "project_entries": proj_entries,
        "skills": tailored.reordered_skills or profile.skills,
        "contact_items": contact_items,
        "contact_line": contact_line,
        "labels": _SECTION_LABELS[dir_key],
        "css": css,
        "page_margin": _MARGIN_MAP[layout.margins],
        "font_scale": str(layout.font_scale),
        "line_height": density["line_height"],
        "section_gap": density["section_gap"],
        "direction": dir_key,
        "lang": "ar" if dir_key == "rtl" else "en",
    }


def render_cv_html(
    tailored: TailoredCV,
    template_id: TemplateId = "classic_harvard",
    layout: LayoutSettings | None = None,
    decisions: dict[str, BulletDecisionUpdate] | None = None,
    direction: str = "ltr",
) -> str:
    ctx = _build_render_context(
        tailored,
        layout or LayoutSettings(),
        decisions or {},
        direction=direction,
    )
    template = _ENV.get_template(f"{template_id}.html")
    return template.render(**ctx)


def render_cv_pdf(
    tailored: TailoredCV,
    template_id: TemplateId = "classic_harvard",
    layout: LayoutSettings | None = None,
    decisions: dict[str, BulletDecisionUpdate] | None = None,
    direction: str = "ltr",
) -> bytes:
    """Render HTML/CSS CV to multi-page ATS-safe PDF using WeasyPrint."""
    from weasyprint import HTML  # Imported lazily so unit tests without GTK/Pango still load app

    html_str = render_cv_html(
        tailored,
        template_id=template_id,
        layout=layout,
        decisions=decisions,
        direction=direction,
    )
    pdf_bytes = HTML(string=html_str).write_pdf()
    if not pdf_bytes:
        raise RuntimeError("WeasyPrint returned empty PDF bytes.")
    return bytes(pdf_bytes)


def render_cv_markdown(
    tailored: TailoredCV,
    decisions: dict[str, BulletDecisionUpdate] | None = None,
) -> str:
    ctx = _build_render_context(tailored, LayoutSettings(), decisions or {})
    p = ctx["profile"]
    lines: list[str] = [f"# {p.contact.full_name}"]
    if p.contact.headline:
        lines.append(f"**{p.contact.headline}**")
    if ctx["contact_line"]:
        lines.append(ctx["contact_line"])
    if ctx["summary_text"]:
        lines.extend(["", "## Summary", ctx["summary_text"]])
    if ctx["experience_entries"]:
        lines.extend(["", "## Experience"])
        for exp in ctx["experience_entries"]:
            dates = f"{exp['start_date']} – {exp['end_date']}" if exp["end_date"] else exp["start_date"]
            lines.append(f"\n### {exp['title']} — {exp['company']} ({dates})")
            for b in exp["bullets"]:
                lines.append(f"- {b}")
    if ctx["project_entries"]:
        lines.extend(["", "## Projects"])
        for proj in ctx["project_entries"]:
            lines.append(f"\n### {proj['name']}")
            for b in proj["bullets"]:
                lines.append(f"- {b}")
    if ctx["skills"]:
        lines.extend(["", "## Skills", ", ".join(ctx["skills"])])
    if p.education:
        lines.extend(["", "## Education"])
        for edu in p.education:
            lines.append(f"- **{edu.degree}**, {edu.field} — {edu.institution} ({edu.end_date})")
    if p.certifications:
        lines.extend(["", "## Certifications", ", ".join(p.certifications)])
    return "\n".join(lines).strip() + "\n"
