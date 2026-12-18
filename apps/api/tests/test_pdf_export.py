"""Unit tests for HTML/CSS template rendering, decision resolution, and Markdown export."""

from app.export.renderer import render_cv_html, render_cv_markdown, resolve_bullet_text
from app.schemas.profile import BulletItem, CandidateProfile, ContactInfo, ExperienceItem
from app.schemas.session import BulletDecisionUpdate, LayoutSettings
from app.schemas.tailoring import BulletRewrite, TailoredCV


def _sample_tailored() -> TailoredCV:
    profile = CandidateProfile(
        contact=ContactInfo(
            full_name="Omar Ahmed",
            headline="Senior AI Engineer",
            email="omar@example.com",
            linkedin="https://linkedin.com/in/omar",
        ),
        summary="Original summary",
        skills=["Python", "FastAPI"],
        experience=[
            ExperienceItem(
                id="exp-1",
                company="TechCorp",
                title="AI Engineer",
                start_date="2022",
                end_date="Present",
                bullets=[
                    BulletItem(id="b-1", text="Original bullet one."),
                    BulletItem(id="b-2", text="Original bullet two."),
                ],
            )
        ],
    )
    return TailoredCV(
        summary_original="Original summary",
        summary_proposed="Tailored AI Engineer summary.",
        bullet_rewrites=[
            BulletRewrite(
                id="b-1",
                original="Original bullet one.",
                proposed="Improved bullet one.",
            ),
            BulletRewrite(
                id="b-2",
                original="Original bullet two.",
                proposed="Improved bullet two.",
            ),
        ],
        reordered_skills=["FastAPI", "Python"],
        profile=profile,
    )


def test_decisions_strictly_honored_in_html_and_markdown():
    tailored = _sample_tailored()
    decisions = {
        "b-1": BulletDecisionUpdate(decision="rejected"),
        "b-2": BulletDecisionUpdate(decision="edited", edited_text="Custom edited bullet two."),
    }
    html = render_cv_html(
        tailored,
        template_id="classic_harvard",
        layout=LayoutSettings(density="compact", margins="narrow", font_scale=1.0),
        decisions=decisions,
    )
    assert "Original bullet one." in html
    assert "Improved bullet one." not in html
    assert "Custom edited bullet two." in html
    assert "Tailored AI Engineer summary." in html

    html_modern = render_cv_html(tailored, template_id="modern_minimal", direction="rtl")
    assert 'dir="rtl"' in html_modern
    assert "tpl-modern_minimal" in html_modern

    md = render_cv_markdown(tailored, decisions=decisions)
    assert "- Original bullet one." in md
    assert "- Custom edited bullet two." in md


def test_resolve_bullet_fallback():
    assert resolve_bullet_text("x", "orig", "prop", {}) == "prop"
    assert resolve_bullet_text("x", "orig", "prop", {"x": BulletDecisionUpdate(decision="accepted")}) == "prop"
    assert resolve_bullet_text("x", "orig", "prop", {"x": BulletDecisionUpdate(decision="rejected")}) == "orig"
    assert resolve_bullet_text("x", "orig", "prop", {"x": BulletDecisionUpdate(decision="edited", edited_text="  ")}) == "prop"


def test_rtl_arabic_headings_and_bidi_ltr_isolation():
    profile = CandidateProfile(
        contact=ContactInfo(
            full_name="عمر أحمد",
            headline="مهندس ذكاء اصطناعي",
            email="omar@example.com",
            phone="+20 100 555 0199",
            location="القاهرة، مصر",
            github="https://github.com/omar-ahmed",
        ),
        summary="مهندس برمجيات بخبرة في FastAPI و PostgreSQL و <script>alert(1)</script>.",
        skills=["Python", "FastAPI", "PostgreSQL"],
        experience=[
            ExperienceItem(
                id="exp-1",
                company="تيك كورب",
                title="مهندس برمجيات أول",
                start_date="2022-01",
                end_date="2026-01",
                bullets=[
                    BulletItem(id="b-1", text="تطوير خدمات FastAPI لمعالجة 50k طلب يومياً مع CI/CD."),
                ],
            )
        ],
    )
    tailored = TailoredCV(
        summary_original=profile.summary,
        summary_proposed=profile.summary,
        bullet_rewrites=[],
        reordered_skills=["FastAPI", "PostgreSQL", "Python"],
        profile=profile,
    )

    html = render_cv_html(tailored, template_id="modern_minimal", direction="rtl")
    assert 'lang="ar" dir="rtl"' in html
    assert "الملخص المهني" in html
    assert "المهارات الأساسية" in html
    assert "الخبرات العملية" in html
    assert ">Summary<" not in html
    assert ">Experience<" not in html
    assert '<bdi dir="ltr">omar@example.com</bdi>' in html
    assert '<bdi dir="ltr">+20 100 555 0199</bdi>' in html
    assert '<bdi dir="ltr">github.com/omar-ahmed</bdi>' in html
    assert '<bdi dir="ltr">FastAPI</bdi>' in html
    assert '<bdi dir="ltr">50k</bdi>' in html
    assert '<bdi dir="ltr">CI/CD</bdi>' in html
    assert "<script>" not in html
    assert "&lt;" in html
