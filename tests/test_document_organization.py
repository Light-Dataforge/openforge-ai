import tempfile
import unittest
from pathlib import Path

from apps.document_workspace import evidence
from apps.document_workspace.store import Store


class DocumentOrganizationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.store = Store(Path(self.tmp.name))
        self.project = self.store.create_project("Research")["id"]
        self.raw = b"Calibration is scheduled for Tuesday. Monitoring has 24 samples."
        self.doc = self.store.add_document(self.project, "Notes.txt", self.raw)

    def edit(self, **values):
        current = self.store.project_detail(self.project)["documents"][0]
        defaults = {
            "name": current["name"],
            "tags": current["tags"],
            "starred": current["starred"],
            "archived": current["archived"],
            "revision": current["organization_revision"],
        }
        defaults.update(values)
        return self.store.organize_document(self.project, self.doc["id"], **defaults)

    def test_rename_tags_favorite_persist_without_changing_bytes_or_identity(self):
        changed = self.edit(
            name="Monitoring.txt",
            tags=["Field work", "REVIEWED", "reviewed"],
            starred=True,
        )
        self.assertEqual(changed["id"], self.doc["id"])
        self.assertEqual(changed["tags"], ["Field work", "reviewed"])
        self.assertTrue(changed["starred"])
        reopened = Store(Path(self.tmp.name))
        stored = reopened.get_document(self.doc["id"])
        self.assertEqual(stored["raw"], self.raw)
        self.assertEqual(stored["sha256"], self.doc["sha256"])
        self.assertEqual(stored["name"], "Monitoring.txt")
        self.assertEqual(
            reopened.search(self.project, "Calibration")[0]["document_name"],
            "Monitoring.txt",
        )

    def test_archive_excludes_keyword_overview_and_semantic_candidates_then_restore(
        self,
    ):
        self.edit(archived=True)
        self.assertFalse(self.store.search(self.project, "Calibration"))
        self.assertFalse(self.store.search(self.project, "summary"))
        self.assertFalse(self.store.search_candidates(self.project))
        self.assertTrue(self.store.get_page(self.doc["id"], 1)["text"])
        self.assertEqual(self.store.get_document(self.doc["id"])["raw"], self.raw)
        # An explicit document scope remains readable for historical source inspection.
        self.assertTrue(self.store.search(self.project, "Calibration", self.doc["id"]))
        self.edit(archived=False)
        self.assertTrue(self.store.search(self.project, "Calibration"))
        self.assertTrue(self.store.search_candidates(self.project))

    def test_saved_citations_notes_and_tables_survive_rename_and_archive(self):
        source = self.store.search(self.project, "Calibration")[0]
        thread = self.store.create_conversation(self.project, "Calibration")
        self.store.add_message(
            thread["id"], "assistant", "Tuesday [1]", [source], "source_excerpts"
        )
        note = self.store.add_note(self.project, "Check Tuesday", self.doc["id"], 1)
        table = evidence.create_table(
            self.store, self.project, "Plan", [self.doc["id"]], ["Calibration?"]
        )
        self.edit(name="Archived notes.txt", archived=True)
        old = self.store.get_conversation(thread["id"])["messages"][0]["citations"][0]
        self.assertEqual(old["document_id"], self.doc["id"])
        self.assertEqual(old["document_name"], "Notes.txt")
        self.assertEqual(
            self.store.project_detail(self.project)["notes"][0]["id"], note["id"]
        )
        self.assertEqual(
            evidence.get_table(self.store, self.project, table["id"])["cells"][0][
                "sources"
            ][0]["text"],
            source["text"],
        )
        with self.assertRaisesRegex(ValueError, "active"):
            evidence.create_table(
                self.store, self.project, "New", [self.doc["id"]], ["Calibration?"]
            )

    def test_stale_revision_and_other_project_cannot_overwrite(self):
        self.edit(starred=True)
        with self.assertRaisesRegex(ValueError, "elsewhere"):
            self.edit(revision=0, name="Stale.txt")
        other = self.store.create_project("Other")["id"]
        with self.assertRaises(ValueError):
            self.store.organize_document(
                other, self.doc["id"], "Wrong.txt", [], False, False, 1
            )
        self.assertEqual(self.store.get_document(self.doc["id"])["name"], "Notes.txt")

    def test_invalid_filename_format_tags_and_flags_do_not_write(self):
        for values in [
            {"name": "../escape.txt"},
            {"name": "Wrong.pdf"},
            {"name": "bad\nname.txt"},
            {"tags": ["tag"] * 9},
            {"tags": ["x" * 31]},
            {"starred": 1},
            {"archived": "yes"},
            {"revision": True},
        ]:
            with self.assertRaises(ValueError):
                self.edit(**values)
        self.assertEqual(
            self.store.get_document(self.doc["id"])["organization_revision"], 0
        )
