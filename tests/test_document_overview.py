import tempfile
import unittest
from pathlib import Path

from apps.document_workspace import evidence, research
from apps.document_workspace.store import Store


class ProjectOverviewTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.store = Store(Path(self.tmp.name))
        self.project = self.store.create_project("Research", "Purpose")["id"]

    def test_empty_overview_has_zero_counts_and_no_invented_activity(self):
        data = self.store.project_overview(self.project)
        self.assertTrue(all(count == 0 for count in data["counts"].values()))
        self.assertEqual(data["uploaded_bytes"], 0)
        self.assertEqual(data["recent_documents"], [])
        self.assertEqual(data["recent_reports"], [])

    def test_counts_and_recent_work_are_scoped_and_archive_aware(self):
        doc = self.store.add_document(
            self.project, "Policy.txt", b"Refunds within 45 days."
        )
        self.store.add_note(self.project, "45-day window", doc["id"], 1)
        self.store.create_conversation(self.project, "Refund question")
        evidence.create_table(
            self.store, self.project, "Policy table", [doc["id"]], ["Refunds?"]
        )
        note_id = research.candidates(self.store, self.project)[0]["id"]
        research.create_report(self.store, self.project, "Policy report", [note_id])
        other = self.store.create_project("Other")["id"]
        self.store.add_document(other, "Private.txt", b"Other project content.")
        self.store.add_note(other, "Must not appear")
        data = self.store.project_overview(self.project)
        self.assertEqual(data["counts"]["active_documents"], 1)
        for key in ["notes", "conversations", "tables", "reports"]:
            self.assertEqual(data["counts"][key], 1)
        self.assertEqual(data["uploaded_bytes"], len(b"Refunds within 45 days."))
        self.assertEqual(data["recent_reports"][0]["title"], "Policy report")
        self.assertNotIn("Must not appear", str(data))
        self.store.organize_document(
            self.project, doc["id"], doc["name"], [], True, True, 0
        )
        data = self.store.project_overview(self.project)
        self.assertEqual(data["counts"]["archived_documents"], 1)
        self.assertEqual(data["counts"]["favorites"], 1)
        self.assertEqual(data["recent_documents"], [])
        self.assertEqual(data["counts"]["notes"], 1)

    def test_recent_findings_are_bounded_and_project_edits_preserve_data(self):
        for i in range(6):
            self.store.add_note(self.project, f"Finding {i}: " + "x" * 300)
        changed = self.store.update_project(
            self.project, "Updated research", "New purpose", "Research", "Purpose"
        )
        self.assertEqual(changed["name"], "Updated research")
        with self.assertRaisesRegex(ValueError, "elsewhere"):
            self.store.update_project(
                self.project, "Stale", "Bad", "Research", "Purpose"
            )
        data = Store(Path(self.tmp.name)).project_overview(self.project)
        self.assertEqual(data["counts"]["notes"], 6)
        self.assertEqual(len(data["recent_notes"]), 4)
        self.assertTrue(all(len(note["text"]) <= 240 for note in data["recent_notes"]))
        self.assertEqual(data["project"]["description"], "New purpose")
