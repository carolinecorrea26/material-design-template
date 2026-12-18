"""Export the Admin Center Advisor tutorial. Requires Python with ReportLab."""

import json
import subprocess
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import KeepTogether, Paragraph, SimpleDocTemplate


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "src/pages/admin/tutorials"
NAVY = "#162C4A"
BLUE = "#174E87"
INK = "#232F3D"
MUTED = "#485B70"
RULE = "#D6DFEB"
MARGIN = 54

BODY = ParagraphStyle(
    "Body", fontName="Helvetica", fontSize=10.5, leading=14.5,
    textColor=colors.HexColor(INK), spaceAfter=6,
)
TITLE = ParagraphStyle(
    "Title", parent=BODY, fontName="Helvetica-Bold", fontSize=28, leading=33,
    textColor=colors.HexColor(NAVY), spaceAfter=10,
)
SECTION = ParagraphStyle(
    "Section", parent=BODY, fontName="Helvetica-Bold", fontSize=17, leading=21,
    textColor=colors.HexColor(BLUE), spaceBefore=16, spaceAfter=5,
    keepWithNext=True,
)
TOPIC = ParagraphStyle(
    "Topic", parent=BODY, fontName="Helvetica-Bold", fontSize=12, leading=15,
    textColor=colors.HexColor(NAVY), spaceBefore=5, spaceAfter=3,
)
DETAIL = ParagraphStyle(
    "Detail", parent=BODY, fontSize=9.5, leading=13, textColor=colors.HexColor(MUTED),
)
CONTENTS = ParagraphStyle("Contents", parent=DETAIL, textColor=colors.HexColor(BLUE))
INTRO = ParagraphStyle("Intro", parent=BODY, keepWithNext=True)
RECIPIENT = ParagraphStyle("Recipient", parent=BODY, spaceAfter=3)
TIMING = ParagraphStyle("Timing", parent=DETAIL, spaceAfter=3)


def paragraph(text, style=BODY):
    return Paragraph(escape(text), style)


def labeled(label, text, style=BODY):
    return Paragraph(f"<b>{escape(label)}</b> {escape(text)}", style)


def page_frame(canvas, document):
    width, height = letter
    canvas.setStrokeColor(colors.HexColor(RULE))
    canvas.line(MARGIN, height - 43, width - MARGIN, height - 43)
    canvas.line(MARGIN, 40, width - MARGIN, 40)
    canvas.setFillColor(colors.HexColor(MUTED))
    canvas.setFont("Helvetica", 9)
    canvas.drawString(MARGIN, height - 33, "Admin Center  /  Tutorials")
    canvas.drawString(MARGIN, 26, document.title)
    canvas.drawRightString(width - MARGIN, 26, str(document.page))


def reference_captions(data, screen_ids):
    screens = data.get("referenceScreens", {})
    return [paragraph(screens[screen_id]["caption"], DETAIL) for screen_id in screen_ids]


def workflow_step(step, data):
    access = step["access"]
    statuses = "  |  ".join(person["label"] for person in access["people"])
    block = [paragraph(step["title"], TOPIC), labeled(f"Acting as {step['actor']}.", statuses, DETAIL)]
    block.extend(paragraph(text) for text in step["paragraphs"])
    if step.get("note"):
        block.append(paragraph(step["note"], DETAIL))
    block.extend(reference_captions(data, step.get("screens", [])))
    if step.get("placeholder"):
        block.append(paragraph(step["placeholder"], DETAIL))
    return KeepTogether(block)


def notification(group, data):
    block = [paragraph(group["label"], TOPIC), paragraph(group["description"])]
    if data["variant"] == "current":
        reference = data["notificationReferences"][group["id"]]
        block.append(labeled("When sent.", reference["whenNotified"], TIMING))
        for email in group["emails"]:
            recipient = email["recipient"]
            screens = reference["screens"].get(recipient, [])
            notes = reference.get("notes", {})
            descriptions = [data["referenceScreens"][screen_id]["caption"] for screen_id in screens]
            if not descriptions:
                descriptions = [notes.get(recipient, "Historical email capture unavailable.")]
            block.extend(labeled(f"{recipient} email.", text, RECIPIENT) for text in descriptions)
        return KeepTogether(block)

    timings = {}
    for email in group["emails"]:
        recipient, template = email["recipient"], email["template"]
        block.append(labeled(f"{recipient} email.", template["description"], RECIPIENT))
        timings.setdefault(template["whenSent"], []).append(recipient)
    if len(timings) == 1:
        block.append(labeled("When sent.", next(iter(timings)), TIMING))
    else:
        block.extend(labeled(f"{' and '.join(recipients)} timing.", text, TIMING)
                     for text, recipients in timings.items())
    return KeepTogether(block)


def question(item):
    block = [paragraph(item["question"], TOPIC)]
    for answer in item["answers"]:
        label = answer.get("label")
        block.append(labeled(f"{label}.", answer["text"]) if label else paragraph(answer["text"]))
    return KeepTogether(block)


def build(data):
    site = data.get("site")
    output = (OUTPUT_DIR / "pdf" / site["key"] / f"{data['id']}.pdf"
              if site else OUTPUT_DIR / "advisor-new-template-tutorial.pdf")
    output.parent.mkdir(parents=True, exist_ok=True)
    story = [
        paragraph(data["title"], TITLE),
        paragraph(data["summary"]),
    ]
    if site:
        story.append(labeled("Site:", f"{site['name']} ({site['key']})"))
    if data["variant"] == "current":
        story.append(paragraph(data["referenceNote"], DETAIL))
        for role, person in data["exampleParticipants"].items():
            name = person.get("name")
            story.append(labeled(f"{role}.", f"{name} ({person['email']})" if name else person["email"], DETAIL))
        story.append(paragraph("The Admin Center guide shows the historical screenshots.", DETAIL))
    else:
        story.append(paragraph("The Admin Center guide includes interactive screens and sample emails.", DETAIL))
    story.append(paragraph("Contents", TOPIC))
    for section in data["sections"]:
        story.append(Paragraph(
            f'<link href="#{section["id"]}">{escape(section["title"])}</link>', CONTENTS,
        ))
    access = [step["access"] for section in data["sections"] for step in section["steps"]]
    story.append(KeepTogether([
        paragraph("Application access in the examples", TOPIC),
        paragraph(access[0]["legend"], DETAIL),
        *(paragraph(explanation, DETAIL) for explanation in dict.fromkeys(
            stage["explanation"] for stage in access
        )),
    ]))

    for section in data["sections"]:
        heading = f'<a name="{section["id"]}"/>{escape(section["title"])}'
        story.extend([Paragraph(heading, SECTION), paragraph(section["description"], INTRO)])
        if site and data["variant"] == "new" and section["id"] == "start" and site["products"]:
            story.append(labeled("Products offered.", ", ".join(site["products"]), INTRO))
        if section["id"] == "notifications":
            story.extend(notification(group, data) for group in data["notifications"])
        elif section["id"] == "troubleshooting":
            story.extend(question(item) for item in data["questions"])
        else:
            story.extend(workflow_step(step, data) for step in section["steps"])

    document = SimpleDocTemplate(
        str(output), pagesize=letter, title=data["title"], author="Admin Center",
        subject=f"{site['name']} ({site['key']})" if site else "Shared tutorial",
        leftMargin=MARGIN, rightMargin=MARGIN, topMargin=58, bottomMargin=52,
        invariant=True,
    )
    document.build(story, onFirstPage=page_frame, onLaterPages=page_frame)


if __name__ == "__main__":
    result = subprocess.run(
        ["node", "scripts/advisor-tutorial-pdf-data.mjs"],
        cwd=ROOT, check=True, stdout=subprocess.PIPE, text=True,
    )
    for tutorial in json.loads(result.stdout):
        build(tutorial)
