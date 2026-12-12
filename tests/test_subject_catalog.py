"""Regression tests for the primary-subject index and bound visual evidence."""
import json
from pathlib import Path

import pytest

from mga_resources.subject_catalog import ALIASES, CATEGORIES, OBJECT_ALIASES, classify
from mga_resources.subject_evidence import PROVIDER_TITLES, REVIEWED, REVIEWED_STYLE


PARENTS = {i["id"]: i["parent"] for i in CATEGORIES}


def subject(title, **record):
    # Deliberately noisy legacy metadata should never promote an organ.
    return classify(dict(title=title, taxonomy=["organs"], **record))


def test_category_tree_and_legacy_links():
    assert len(PARENTS) == len(CATEGORIES)
    assert all(not row["parent"] or row["parent"] in PARENTS for row in CATEGORIES)
    assert all(PARENTS[parent] is None for parent in PARENTS.values() if parent)
    for legacy in ("animals", "people", "organs", "tissues_vessels", "cells", "organelles",
                   "molecules", "microbes", "lab_equipment", "experimental_actions",
                   "clinical_workflow", "omics_data"):
        assert ALIASES[legacy]
        assert all(slug in PARENTS for slug in ALIASES[legacy])
    assert "samples" in ALIASES["clinical_workflow"]
    assert {"肺", "lungs"} <= set(OBJECT_ALIASES["lung"])
    assert "星形胶质细胞" in OBJECT_ALIASES["astrocyte"]


@pytest.mark.parametrize("title,root,related", [
    ("Pulmonary function test child", "clinical_exams", "lung"),
    ("Defibrillator", "medical_devices", "heart"),
    ("fly star eye", "animals", "eye"),
    ("Astrocyte", "cells", "brain"),
    ("Dying Neutrophil", "cells", None),
    ("Urine Sample", "samples", "kidney"),
    ("Centrifuge", "lab_equipment", None),
    ("liver fluke adult", "microbes", "liver"),
    ("eye drop", "clinical_care", "eye"),
    ("Thyroid ultrasound female", "clinical_exams", "thyroid"),
    ("Kidney Organoid", "tissues_vessels", "kidney"),
    ("Mouse with RNN brain", "animals", "brain"),
    ("kidney beans", "illustration", None),
    ("Lung cancer cell", "cells", "lung"),
    ("untitled", None, None),
    ("肝细胞", "cells", "liver"),
    ("中性粒细胞", "cells", None),
])
def test_context_is_not_primary_subject(title, root, related):
    result = subject(title, source="togo", tags=["Brain", "Kidney", "Heart", "Organs", "Human"])
    assert PARENTS[result["category"]] == root
    if related:
        assert related in result["related"]
    else:
        assert not result["related"]


@pytest.mark.parametrize("title,canonical", [
    ("Lung", "lung"), ("Human Lungs", "lung"), ("肺", "lung"),
    ("Lung (detailed)", "lung"), ("Mouse Brain Sagittal", "brain"),
    ("Lungs and Trachea", "lung"), ("Lungs with cancer", "lung cancer"),
    ("Lungs with cancer and Trachea", "lung cancer"),
    ("Kidneys", "kidney"), ("thyroid cancer head", "thyroid cancer"),
    ("heart cross section 2", "heart"), ("pituitary gland (in brain)", "pituitary gland"),
    ("Gall bladder", "gallbladder"), ("Small intestine", "small intestine"),
    ("Fruit fly ovary", "ovary"), ("fly testis", "testis"),
])
def test_primary_anatomical_views(title, canonical):
    result = subject(title)
    assert PARENTS[result["category"]] == "organs"
    assert result["object"] == canonical
    assert canonical not in result["related"]


@pytest.mark.parametrize("title,leaf", [
    ("T cell receptor", "receptors"), ("T cell", "immune_cells"),
    ("cell culture", "lab_procedures"), ("cell membrane", "membranes"),
    ("liver cancer cell", "tumor_cells"), ("tumor", "tumors"),
    ("Blood collection tube", "labware"), ("blood sample", "fluid_samples"),
    ("Biochemical test using a centrifuge", "lab_procedures"),
    ("centrifuge tube", "labware"), ("centrifugation", "lab_procedures"),
    ("pipette tip", "labware"), ("pipette", "instruments"), ("pipetting", "lab_procedures"),
    ("mouse injection", "animal_procedures"), ("thyroid fine needle aspiration cytology", "diagnostics"),
    ("Homo sapiens — cone cell — raster", "other_cells"),
    ("CD8 TCell", "immune_cells"), ("T细胞", "immune_cells"),
    ("Yellow fever mosquito", "arthropods"), ("Three chambers test", "animal_procedures"),
    ("Embryo 10 cells stage", "development"), ("Ustilago maydis", "fungi"),
    ("Nannochloropsis sp.", "algae"), ("Lung cancer cells", "tumor_cells"),
    ("ABC123", "unclassified"), ("", "unclassified"),
])
def test_distinguish_procedures_equipment_and_named_cells(title, leaf):
    assert subject(title, source="arcadia")["category"] == leaf


@pytest.mark.parametrize("title,leaf", [
    ("mouse cage", "instruments"), ("Mouse cage with bedding", "instruments"),
    ("Mouse Head", "body_parts"), ("mouse cns", "body_parts"),
    ("Mouse unfertilized egg", "development"), ("mouse embryoearly", "development"),
    ("mouse lever", "animal_procedures"), ("Open field with mouse", "animal_procedures"),
    ("spectral ami five mouse", "instruments"), ("spectral lago one mouse", "instruments"),
    ("T maze test mouse placed in one arm with food", "animal_procedures"),
    ("C57BL6 Mouse with headcap and fibers", "animal_procedures"),
    ("C2C12 (mouse myoblast cell line)", "cell_lines"),
])
def test_contextual_mouse_does_not_mean_whole_mouse(title, leaf):
    result = subject(title, source="bioicons", upstream_category="Imaging")
    assert result["category"] == leaf
    assert result["object"] != "mouse"
    assert "mouse" in result["related"]


@pytest.mark.parametrize("title,root", [
    ("Mouse running", "animals"), ("Walking Mouse", "animals"),
    ("Young female teacher making a cross with arms", "people"),
    ("Aged female teacher making a circle with arms", "people"),
    ("Examination scene (male)", "clinical_care"),
    ("Blue LED", "lab_equipment"), ("Tip link", "organelles"),
])
def test_additional_subject_regressions(title, root):
    assert PARENTS[subject(title)["category"]] == root


@pytest.mark.parametrize("title,leaf", [
    ("Adult female American dog tick", "arthropods"),
    ("Japanese sea cucumber", "other_animals"),
    ("Creeping bird's foot trefoil", "botany"),
    ("Spreading earthmoss adult gametophore", "botany"),
    ("Adult hooded rat running", "rodents"),
    ("Young female researcher making a cross with arms", "staff"),
    ("Spreading earthmoss protoplast", "other_cells"),
    ("Two spotted cricket expressing GFP", "arthropods"),
    ("Zebrafish 2-cell embryo", "development"),
    ("Generic GWAS", "informatics"),
    ("Chloroplast", "compartments"),
    ("Portable DNA sequencer", "instruments"),
    ("HIV Self Test", "diagnostics"),
    ("Arteriosclerosis test male", "diagnostics"),
    ("Treadmill test female", "diagnostics"),
    ("FlyEM hemibrain", "nervous"),
    ("Wash Hands", "activities"),
    ("Malaria Negative", "diagnostics"),
    ("Ureteric stalk with renal vesicle", "tissues"),
    ("Running-wheel activity test", "animal_procedures"),
    ("Male hip joint", "musculoskeletal"),
    ("Zebrafish brain top view", "nervous"),
    ("Trachea and bronchial tree", "respiratory"),
    ("B cell with IgM receptors", "immune_cells"),
    ("Olfactory receptor cell", "neural_cells"),
    ("Cell intermediate filament", "subcellular"),
    ("Drosophila fluorescent mushroom bodies", "body_parts"),
    ("Endocytosis 2D", "cell_processes"),
    ("Glass anemone 16 cell stage embryo", "development"),
    ("Bacterial ribosomes with mRNA", "compartments"),
    ("Bacteria culture loop", "labware"),
    ("Burette clamp", "labware"),
    ("Liquid chromatography machine", "instruments"),
    ("qPCR machine", "instruments"),
    ("96well pcr plate sky", "labware"),
    ("Western blot transfer device", "instruments"),
    ("Multiwell plate liquids", "labware"),
    ("Counting chamber 3d 1", "labware"),
    ("Cell sorter", "instruments"),
    ("Ions lightblue", "chemicals"),
    ("emptycell 3d 2", "other_cells"),
    ("Mitochondrium blue", "compartments"),
    ("powdery mildew colony", "fungi"),
    ("Mycobacterium tuberculosis", "bacteria"),
    ("Pill bug", "arthropods"),
    ("Anemone polyp", "other_animals"),
    ("CPAP machine", "care_devices"),
    ("Blood smear unstained", "other_samples"),
    ("Ultrasound device", "care_devices"),
    ("Colonofiberscopy female", "diagnostics"),
    ("Malaria testing", "diagnostics"),
    ("Influenza test male", "diagnostics"),
    ("Aortic dissection", "conditions"),
    ("Female scientist pipetting", "lab_procedures"),
    ("Microscope operation in PPE suit", "lab_procedures"),
    ("Taking blood sample", "lab_procedures"),
    ("Laminin network", "proteins"),
    ("Single cell RNA-seq", "informatics"),
    ("Label for industry scientist", "symbols"),
    ("Pickup truck", "settings"),
    ("Counting raster", "unclassified"),
    ("Type1", "unclassified"),
])
def test_context_across_primary_subjects(title, leaf):
    assert subject(title)["category"] == leaf


def test_evidence_from_provider_metadata_is_scoped():
    assert subject("Liver ALT", source="healthicons", tags=["Organ"])["category"] == "digestive"
    assert subject("Liver ALT")["category"] == "unclassified"
    ramp = subject("Gradient", source="nih-bioart", description="Vertical gradient legend for a heatmap.")
    assert ramp["category"] == "plots"
    assert subject("Gradient")["category"] == "unclassified"
    assert subject("Bottles translucent 2D", source="bioicons", upstream_category="Chemistry")["category"] == "labware"


def test_style_requires_evidence_independent_of_file_extension():
    assert subject("Heart", format="svg", source="bioicons")["style"] == "unknown"
    assert subject("Heart", format="png", source="togo")["style"] == "unknown"
    assert subject("Heart", source="healthicons", source_id="icons/svg/outline/body/heart.svg")["style"] == "line"
    assert subject("Heart", source="healthicons", source_id="icons/svg/filled/body/heart.svg")["style"] == "flat"
    assert subject("Mouse", tags=["silhouette"])["style"] == "silhouette"
    assert subject("Lung", appearance={"representation": ["shaded"]})["style"] == "detailed"
    rep = {"style": {"representation": {"values": ["line_art"]}}}
    assert subject("Lung", appearance=rep)["style"] == "line"
    assert subject("Lung", appearance={"detail": ["detailed"]})["style"] == "detailed"
    assert subject("Flat bone", tags=["Flat"])["style"] == "unknown"
    for tag, expected in (("Flat", "flat"), ("Volumetric", "detailed"),
                          ("Schematic", "unknown"), ("Gradients", "unknown")):
        result = subject("Protein", source="nih-bioart", upstream_category=["Image Style"], tags=[tag])
        assert result["style"] == expected


def test_more_specific_provider_title_only_applies_to_exact_file():
    for (sha, preview), (short, full) in PROVIDER_TITLES.items():
        original = subject(short, source="bioicons", sha256=sha, preview_sha256=preview)
        detailed = subject(full, source="togo")
        assert original["basis"] == "matching file provenance"
        assert original["category"] == detailed["category"] != "unclassified"
        assert original["object"] == detailed["object"]
        assert subject(short, sha256=sha, preview_sha256="0"*64)["basis"] != "matching file provenance"
        assert subject("unrelated", sha256=sha, preview_sha256=preview)["basis"] != "matching file provenance"


def test_review_requires_matching_file_and_preview():
    for (sha, preview), (category, name) in REVIEWED.items():
        result = subject("unknown", sha256=sha, preview_sha256=preview)
        assert (result["category"], result["object"]) == (category, name)
        assert category in PARENTS and PARENTS[category]
        assert subject("unknown", sha256=sha, preview_sha256="0"*64)["category"] == "unclassified"
        assert subject("unknown", sha256="0"*64, preview_sha256=preview)["category"] == "unclassified"
    for (sha, preview), style in REVIEWED_STYLE.items():
        assert subject("unknown", sha256=sha, preview_sha256=preview)["style"] == style
        assert subject("unknown", sha256=sha, preview_sha256="0"*64)["style"] == "unknown"


def test_review_bindings_have_records():
    folder = Path(__file__).resolve().parents[1] / "data" / "visual-reviews"
    keys = set()
    # Only the reviews with scientific assertions can supply subject overrides.
    # The much larger image-scope reviews do not classify individual subjects.
    for name in (
        "bioicons-servier-42251588741-sample.json",
        "bioicons-thermometer-20261107-scientific.json",
        "commons-20261107-scientific.json",
        "gap-candidates-42280422940-scientific.json",
        "lysosome-rodent-actions-42293672125-scientific.json",
        "open-pain-20261107-scientific.json",
        "remaining-role-details-43476227920.json",
        "resume-zero-results-43467539792.json",
        "togo-42249870031-sample.json",
    ):
        path = folder / name
        for entry in json.loads(path.read_bytes()).get("items", []):
            if isinstance(entry, dict) and (entry.get("scientific_assertions") or {}).get("object"):
                keys.add((entry.get("original_sha256") or entry["sha256"], entry["preview_sha256"]))
    assert REVIEWED.keys() <= keys
