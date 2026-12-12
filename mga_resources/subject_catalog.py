"""Primary illustrated subjects and independent, evidence-based style hints.

Use one provenance record at a time. Original provider tags describe context
as well as content, so a tag never promotes a picture into the organ browser.
This module does not change licensing, editability or release eligibility.
"""
from __future__ import annotations

from functools import lru_cache
import re
import unicodedata

from .subject_evidence import PROVIDER_TITLES, REVIEWED, REVIEWED_STYLE


CATEGORIES: list[dict] = []


def _group(key, zh, en, children=""):
    CATEGORIES.append(dict(id=key, parent=None, zh=zh, en=en))
    for entry in children.splitlines():
        if entry.strip():
            code, title, label = entry.split(maxsplit=2)
            CATEGORIES.append(dict(id=code, parent=key, zh=title, en=label))


_group("animals", "动物", "Animals", """
rodents 啮齿动物 Rodents
mammals 其他哺乳动物 Other mammals
birds 鸟类 Birds
fish 鱼类 Fish
herpetofauna 两栖和爬行动物 Amphibians and reptiles
arthropods 节肢动物 Arthropods
other_animals 其他动物 Other animals
""")
_group("plants", "植物与藻类", "Plants & algae", """
botany 植物 Plants
algae 藻类 Algae
""")
_group("people", "人物", "People", """
staff 医护与研究人员 Health and research workers
human_figures 人物与人群 People and groups
activities 日常活动 Activities
""")
_group("organs", "器官", "Organs", """
cardiac 心脏 Heart
respiratory 呼吸器官 Respiratory organs
digestive 消化器官 Digestive organs
urinary 泌尿器官 Urinary organs
nervous 脑与脊髓 Brain and spinal cord
sensory 感觉器官 Sense organs
endocrine 内分泌器官 Endocrine organs
reproductive 生殖器官 Reproductive organs
immune_organs 免疫器官 Immune organs
""")
_group("tissues_vessels", "组织、血管与身体部位", "Tissues, vessels & body parts", """
vessels 血管与淋巴管 Blood and lymph vessels
musculoskeletal 骨骼与肌肉 Bones and muscles
tissues 组织 Tissues
body_parts 身体部位与解剖系统 Body parts and systems
""")
_group("cells", "细胞", "Cells", """
immune_cells 免疫细胞 Immune cells
blood_cells 其他血细胞 Other blood cells
neural_cells 神经细胞与胶质细胞 Neurons and glia
tumor_cells 肿瘤细胞 Tumor cells
cell_lines 细胞系 Cell lines
other_cells 其他细胞 Other cells
""")
_group("organelles", "细胞结构", "Cell structures", """
compartments 细胞器与细胞核 Organelles and nuclei
membranes 膜与囊泡 Membranes and vesicles
subcellular 其他亚细胞结构 Other subcellular structures
""")
_group("molecules", "分子", "Molecules", """
nucleic_acids 核酸与遗传物质 Nucleic acids and genetic material
proteins 蛋白质与肽 Proteins and peptides
receptors 受体与转运蛋白 Receptors and transporters
chemicals 化合物与小分子 Compounds and small molecules
""")
_group("microbes", "微生物与寄生虫", "Microbes & parasites", """
bacteria 细菌与古菌 Bacteria and archaea
viruses 病毒 Viruses
fungi 真菌 Fungi
parasites 寄生虫与原生生物 Parasites and protists
other_microbes 其他微生物 Other microbes
""")
_group("processes", "生理与发育过程", "Physiology & development", """
development 胚胎与发育 Embryos and development
physiology 生理过程 Physiological processes
cell_processes 细胞与分子过程 Cellular and molecular processes
""")
_group("lab_equipment", "实验设备与耗材", "Lab equipment", """
instruments 实验仪器 Instruments
labware 实验器皿与耗材 Labware and supplies
""")
_group("experimental_actions", "实验操作", "Experimental actions", """
animal_procedures 动物实验操作 Animal procedures
lab_procedures 实验流程 Lab procedures
""")
_group("clinical_exams", "临床检查", "Clinical examinations", """
diagnostics 检查与检测 Tests and examinations
clinical_imaging 医学影像 Medical imaging
""")
_group("medical_devices", "医疗器械与防护", "Medical devices", """
care_devices 医用设备 Medical equipment
ppe 防护用品 Protective equipment
""")
_group("samples", "样本", "Specimens", """
fluid_samples 体液样本 Fluid specimens
other_samples 其他标本 Other specimens
""")
_group("clinical_care", "临床与健康", "Clinical care", """
treatments 治疗与护理 Treatment and care
medication 药品与避孕用品 Medicines and contraceptives
conditions 症状与疾病 Conditions and symptoms
tumors 肿瘤与病灶 Tumors and lesions
health_services 医疗服务与专科 Services and specialties
""")
_group("omics_data", "组学与数据", "Omics & data", """
plots 图表与数据可视化 Charts and plots
informatics 计算与组学 Computing and omics
""")
_group("illustration", "图示与场景", "Diagrams & settings", """
symbols 符号与文字 Signs and typography
settings 场景、建筑与交通 Places and transport
objects 日常物品 Everyday objects
food 食物与营养 Food and nutrition
""")
_group("unclassified", "待核实", "Pending review")


ALIASES = {x["id"]: [x["id"]] for x in CATEGORIES if x["parent"] is None}
ALIASES["clinical_workflow"] = ["clinical_exams", "medical_devices", "samples", "clinical_care"]


def _norm(value):
    value = unicodedata.normalize("NFKC", str(value or "")).casefold()
    return re.sub(r"[\W_]+", " ", value).strip()


def _style(record, tags, binding):
    if binding in REVIEWED_STYLE:
        return REVIEWED_STYLE[binding]
    appearance = record.get("appearance") or {}
    if isinstance(appearance, dict):
        hints = appearance.get("style")
        if not isinstance(hints, dict):
            hints = appearance
        rep = hints.get("representation") or []
        if isinstance(rep, dict):
            rep = rep.get("values", [])
        if isinstance(rep, str):
            rep = [rep]
        for key, style in (("silhouette", "silhouette"), ("shaded", "detailed"),
                           ("flat_fill", "flat"), ("line_art", "line")):
            if key in rep:
                return style
        detail = hints.get("detail")
        if isinstance(detail, dict):
            detail = detail.get("value")
        if detail in ("detailed", ["detailed"]) or "3d_render" in rep:
            return "detailed"
    title = _norm(record.get("title"))
    if "silhouette" in title.split() or "silhouette" in tags or _norm(record.get("description")).startswith("silhouette of "):
        return "silhouette"
    # NIH exports Image Style and general-purpose tags together. Require the
    # Image Style metadata for flat and volumetric artwork. Schematic, vector,
    # monochrome and gradient alone do not establish a representation.
    if record.get("source") == "nih-bioart" and "Image Style" in (record.get("upstream_category") or []):
        if "flat" in tags:
            return "flat"
        if "volumetric" in tags:
            return "detailed"
    if record.get("source") == "healthicons":
        path = record.get("source_id", "")
        if "/outline" in path:
            return "line"
        if "/filled" in path:
            return "flat"
    if "tricolor stroke" in tags or "tricolor" in tags or "flat design" in tags:
        return "flat"
    if "line art" in tags or "line drawing" in tags:
        return "line"
    if "realistic" in tags or "shaded" in tags or title.endswith(" detailed"):
        return "detailed"
    return "unknown"


def _terms(table):
    for line in table.strip().splitlines():
        cat, zh, en, *aliases = line.split("|")
        for phrase in (en, zh, *aliases):
            yield _norm(phrase), (cat, en, zh)


_ORGANS = dict(_terms("""
cardiac|心脏|heart|hearts|心
respiratory|肺|lung|lungs|肺脏
respiratory|气管|trachea
respiratory|喉|larynx
digestive|肝脏|liver|肝
digestive|胰腺|pancreas
digestive|胃|stomach
digestive|肠|intestine|intestines|bowel
digestive|大肠|large intestine|large intestines
digestive|小肠|small intestine|small intestines
digestive|结肠|colon
digestive|直肠|rectum
digestive|胆囊|gallbladder|gall bladder
digestive|食管|esophagus|oesophagus|食道
digestive|阑尾|appendix
urinary|肾脏|kidney|kidneys|肾
urinary|膀胱|bladder|urinary bladder
urinary|输尿管|ureter
nervous|脑|brain|大脑
nervous|小脑|cerebellum
nervous|脊髓|spinal cord
sensory|眼球|eye|eyes|eyeball|眼睛
sensory|耳|ear|ears
sensory|内耳|inner ear
sensory|皮肤|skin
sensory|舌|tongue
endocrine|甲状腺|thyroid|thyroid gland
endocrine|肾上腺|adrenal gland|adrenal glands
endocrine|垂体|pituitary gland|pituitary
reproductive|子宫|uterus|womb
reproductive|前列腺|prostate|prostate gland
reproductive|卵巢|ovary|ovaries
reproductive|睾丸|testis|testes|testicle|testicles
reproductive|胎盘|placenta
immune_organs|脾脏|spleen|脾
immune_organs|胸腺|thymus
immune_organs|扁桃体|tonsil|tonsils
digestive|唾液腺|salivary gland|salivary glands
digestive|腮腺|parotid gland
sensory|外耳|external ear
immune_organs|淋巴结|lymph node|lymph nodes
"""))

# An organ noun must stand alone or carry only documented view, species or
# pathology modifiers. A broad anatomical substring would match procedures,
# models, food, equipment and even parasites.
_VIEW_PREFIX = re.compile(
    r"^(?:(?:normal|healthy|human|generic|silhouette|whole|mouse pup|mouse|mice|rat|cat|"
    r"monkey|marmoset|sheep|zebrafish|drosophila|fruit fly|fly|sagittal|mid sagittal(?! plane)|"
    r"(?:frontal|horizontal|mid sagittal) plane of the) )+"
)
_VIEW_SUFFIX = re.compile(
    r"(?: (?:[0-9]+|3d|anterior|lateral|dorsal|ventral|sagittal|horizontal|coronal|outline|basic|"
    r"normal|green drawing|front|back|lobe|lobes|silhouette|exploded|section|slices?|slice2|"
    r"interior|cross|cros|crosssection|one color|above|side|white|schematic|"
    r"chambers visible|conduction|nodes branches fibers|vascularization|valves|"
    r"view|detailed|labeled|segmentation|from top|top view|from behind|part|vision|basal ganglia|"
    r"amygdala|hippocampus|with emphasis on hippocampus|with colorful neurons|"
    r"cortex|brainstem|cerebellum|v2|with s1))+$"
)
_PATHOLOGY = re.compile(
    r"(?:fatty|cirrhotic|fibrotic|astigmatic|long sighted|short sighted|diabetic retinopathy|"
    r"multicystic dysplastic|polycystic|inflamed) (.+?)(?: disease)?|"
    r"(.+?) (?:cancer(?: head)?|with hcc|cyst|ulcer|(?:first|second|third) degree burn)"
)


def _organ(title):
    name = _VIEW_PREFIX.sub("", title)
    if name in {"brain1", "brain2"}:
        name = "brain"
    if name not in _ORGANS:
        name = _VIEW_SUFFIX.sub("", name)
    if name in _ORGANS:
        return _ORGANS[name]
    if name in {"lungs and trachea", "lung and trachea"}:
        return _ORGANS["lung"]
    if name in {"lungs with cancer", "lungs with cancer and trachea", "lung with cancer"}:
        return "respiratory", "lung cancer", "肺癌"
    if name == "structure of lymph nodes":
        return _ORGANS["lymph node"]
    if name == "pituitary gland in brain":
        return _ORGANS["pituitary"]
    match = _PATHOLOGY.fullmatch(name)
    if match:
        site = match[1] or match[2]
        if site in _ORGANS:
            cat, _, zh = _ORGANS[site]
            name = name.removesuffix(" head")
            return cat, name, zh + "癌" if name.endswith(" cancer") else ""
    return None


# Ordered subject phrases. Avoid promoting isolated context words from a
# description or tag. More specific procedures/components precede organisms.
_TERMS = dict(_terms("""
animal_procedures|悬尾试验|tail suspension|tail suspension test
animal_procedures|动物固定|restraint|restrain
lab_procedures|离心机操作|centrifuge use|centrifuge user
tissues|软骨|cartilage
musculoskeletal|骨|bone|bones
body_parts|手臂|arm
symbols|表格|form
human_figures|人|human
informatics|计算机显示器|computer monitor
proteins|组蛋白复合物|histone complex
proteins|组蛋白八聚体|histone octamer
arthropods|鲎|horseshoe crab
arthropods|飞虱|planthopper
other_animals|线虫|nematode
diagnostics|肺功能检查|pulmonary function test|spirometry|肺功能测试
diagnostics|血压测量|blood pressure measurement
diagnostics|心电图|electrocardiogram|ecg|ekg
clinical_imaging|甲状腺超声|thyroid ultrasound
diagnostics|临床检查|clinical examination
clinical_imaging|超声检查|ultrasound examination
health_services|门诊咨询|clinical consultation|examination scene|examination scene female|examination scene male
care_devices|除颤器|defibrillator
care_devices|听诊器|stethoscope
care_devices|呼吸机|ventilator
care_devices|注射器|syringe|syringes
care_devices|血压计|sphygmomanometer|blood pressure monitor
care_devices|体温计|thermometer
fluid_samples|尿液样本|urine sample|urine specimen|尿样
fluid_samples|血液样本|blood sample|blood specimen|血样
fluid_samples|唾液样本|saliva sample
other_samples|粪便样本|stool sample
medication|滴眼液|eye drops|eye drop
labware|培养皿|petri dish|petri dishes|culture dish|cc dish
labware|移液器吸头|pipette tip|pipette tips
labware|采血管|blood collection tube|blood sample tube
labware|烧瓶|flask|flasks
labware|烧杯|beaker|beakers
labware|试管|test tube|test tubes
labware|离心管|centrifuge tube|centrifuge tubes|microcentrifuge tube
labware|微孔板|well plate|microplate
instruments|小鼠笼|mouse cage|mouse cage with bedding
instruments|大鼠笼|rat cage|rat cage with bedding
instruments|蓝色发光二极管|blue led
membranes|顶端连接丝|tip link
instruments|离心机|centrifuge|microcentrifuge|centrigfuge
instruments|显微镜|microscope
instruments|移液器|pipette|pipettes|micropipette|pipetman|pipettor
instruments|培养箱|incubator
lab_procedures|细胞培养|cell culture
lab_procedures|移液|pipetting
lab_procedures|离心操作|centrifugation
parasites|肝吸虫|liver fluke
food|芸豆|kidney beans
tissues|血脑屏障|blood brain barrier
receptors|T细胞受体|t cell receptor|tcr
receptors|B细胞受体|b cell receptor|bcr
membranes|细胞膜|cell membrane|plasma membrane
membranes|外泌体|exosome|exosomes
compartments|线粒体|mitochondrion|mitochondria
compartments|细胞核|nucleus|nuclei
compartments|高尔基体|golgi apparatus|golgi
compartments|溶酶体|lysosome|lysosomes
compartments|自噬溶酶体|autolysosome
compartments|内体|endosome|endosomes
compartments|过氧化物酶体|peroxisome|peroxisomes
compartments|自噬体|autophagosome
compartments|核仁|nucleolus
compartments|内质网|endoplasmic reticulum
compartments|核糖体|ribosome|ribosomes
tumor_cells|肿瘤细胞|tumor cell|tumour cell|tumor cells|tumour cells
tumor_cells|癌细胞|cancer cell|cancer cells
immune_cells|树突状细胞|dendritic cell|dendritic cells
immune_cells|巨噬细胞|macrophage|macrophages
immune_cells|中性粒细胞|neutrophil|neutrophils
immune_cells|淋巴细胞|lymphocyte|lymphocytes
immune_cells|单核细胞|monocyte|monocytes
immune_cells|T细胞|t cell|t cells|t lymphocyte|tcell
immune_cells|CD8阳性T细胞|cd8 t cell|cd8 tcell|cd8 t cells|cd8 positive t cell
immune_cells|CD4阳性T细胞|cd4 t cell|cd4 tcell|cd4 t cells|cd4 positive t cell
immune_cells|调节性T细胞|regulatory t cell|regulatory t cells|treg|tregs
immune_cells|细胞毒性T细胞|cytotoxic t cell|cytotoxic t cells
immune_cells|辅助性T细胞|helper t cell|helper t cells|t helper cell
immune_cells|B细胞|b cell|b cells|b lymphocyte|bcell|b cel
immune_cells|自然杀伤细胞|natural killer cell|nk cell|nk cells
immune_cells|嗜酸性粒细胞|eosinophil|eosinophils
immune_cells|嗜碱性粒细胞|basophil|basophils
immune_cells|肥大细胞|mast cell|mast cells
blood_cells|血小板|platelet|platelets|platetelet
blood_cells|红细胞|erythrocyte|erythrocytes|red blood cell|red blood cells|rbc
immune_cells|白细胞|white blood cell|white blood cells|leukocyte|leukocytes
neural_cells|星形胶质细胞|astrocyte|astrocytes
neural_cells|神经元|neuron|neurons|nerve cell
neural_cells|中间神经元|interneuron|interneurons
neural_cells|小胶质细胞|microglia|microglial cell
neural_cells|少突胶质细胞|oligodendrocyte
other_cells|成纤维细胞|fibroblast|fibroblasts
other_cells|肝细胞|hepatocyte|hepatocytes
other_cells|心肌细胞|cardiomyocyte|cardiomyocytes|cardiac myocytes
other_cells|内皮细胞|endothelial cell|endothelial cells
other_cells|上皮细胞|epithelial cell|epithelial cells
other_cells|干细胞|stem cell|stem cells
other_cells|细胞|cell|cells
other_cells|诱导多能干细胞|induced pluripotent stem cell|ipsc|ipscs
other_cells|黑色素细胞|melanocyte
blood_cells|巨核细胞|megakaryocyte
immune_cells|粒细胞|granulocyte|granulocytes
proteins|抗体|antibody|antibodies
proteins|组蛋白|histone|histones
proteins|限制性内切酶|restriction enzyme
nucleic_acids|核小体|nucleosome
nucleic_acids|脱氧核糖核酸|dna
nucleic_acids|核糖核酸|rna
medication|药片|drug tablet|medicine tablets
medication|胶囊|drug capsule|medicine capsules
medication|疫苗|vaccine
informatics|笔记本电脑|laptop
informatics|计算机|computer
human_figures|患者|patient|patients
staff|医生|doctor|physician
staff|护士|nurse
staff|科学家|scientist|scientists
nucleic_acids|质粒|plasmid|plasmids
nucleic_acids|染色体|chromosome|chromosomes
chemicals|葡萄糖|glucose
viruses|噬菌体|bacteriophage|phage
bacteria|大肠杆菌|escherichia coli|e coli
vessels|主动脉|aorta
vessels|血管|blood vessel|blood vessels
vessels|动脉|artery|arteries
vessels|静脉|vein|veins
vessels|毛细血管|capillary|capillaries
"""))
_ANIMALS = dict(_terms("""
rodents|豚鼠|guinea pig|guinea pigs
rodents|小鼠|mouse|mice
rodents|大鼠|rat|rats
rodents|仓鼠|hamster
mammals|兔|rabbit|rabbits
mammals|猪|pig|pigs
mammals|猴|monkey|monkeys
mammals|猕猴|macaque
fish|斑马鱼|zebrafish|danio rerio
arthropods|果蝇|fruit fly|drosophila|drosophila melanogaster|fruitfly
arthropods|蜱|tick|ticks
arthropods|蚊子|mosquito|mosquitoes
herpetofauna|非洲爪蟾|xenopus laevis
"""))
_CONTEXT = {
    "pulmonary function test": "lung", "defibrillator": "heart",
    "astrocyte": "brain", "microglia": "brain", "hepatocyte": "liver",
    "thyroid ultrasound": "thyroid", "urine sample": "kidney", "cardiomyocyte": "heart", "electrocardiogram": "heart",
}


def _pattern(terms):
    ordered = sorted(terms, key=lambda item: (-len(item), item))
    return re.compile(r"\b(?:" + "|".join(map(re.escape, ordered)) + r")\b")


OBJECT_ALIASES: dict[str, list[str]] = {}
for _table in (_ORGANS, _TERMS, _ANIMALS):
    for _term, (_, _name, _) in _table.items():
        if _term != _name:
            OBJECT_ALIASES.setdefault(_name, []).append(_term)


_PART = _pattern(_ORGANS)
_STANDALONE = {"cell", "cells", "细胞", "human", "人", "form", "arm", "bone", "bones", "骨"}
_NAMED = _pattern(_TERMS.keys() - _STANDALONE)
_SPECIES = _pattern(_ANIMALS)

# Provider-specific categories are used only where the upstream category
# describes the object. Broad tags like "anatomy", "mouse" or "lung" are
# deliberately insufficient to select a specific anatomy or cell.
_BIO = {
    "animals": "other_animals", "general items": "objects", "lab apparatus": "instruments",
    "microbiology": "other_microbes", "intracellular components": "subcellular",
    "nucleic acids": "nucleic_acids", "plants algae": "botany", "chemistry": "chemicals",
    "cell membrane": "membranes", "genetics": "nucleic_acids", "parasites": "parasites",
    "amino acids": "chemicals", "receptors channels": "receptors", "tissues": "tissues",
    "safety symbols": "symbols", "people other": "human_figures", "cell types": "other_cells",
    "procedures": "lab_procedures", "scientific graphs": "plots", "machine learning": "informatics",
    "chemo and bioinformatics": "informatics", "viruses": "viruses",
    "molecular modelling": "informatics", "computer hardware": "informatics",
    "cell lines": "cell_lines", "genomics": "informatics", "peptides": "proteins",
    "extracellular matrix": "tissues",
}
_HEALTH = {
    "symbols": "symbols", "people": "human_figures", "devices": "care_devices",
    "body": "body_parts", "conditions": "conditions", "typography": "symbols",
    "specialties": "health_services", "diagnostics": "diagnostics", "objects": "objects",
    "places": "settings", "emotions": "human_figures", "nutrition": "food",
    "shapes": "symbols", "medications": "medication", "contraceptives": "medication",
    "ppe": "ppe", "vehicles": "settings", "zoonoses": "conditions", "exercise": "activities",
}
_TAG_GROUPS = [
    ("receptors", {"receptor", "transporter"}), ("proteins", {"protein", "proteins"}),
    ("chemicals", {"compound"}), ("subcellular", {"cell element", "organelles"}),
    ("other_cells", {"cells", "cell type"}), ("tissues", {"human tissue"}),
    ("viruses", {"viruses", "virus"}), ("bacteria", {"bacteria", "archaea"}),
    ("fungi", {"fungi"}), ("algae", {"algae"}), ("botany", {"botany", "plants"}),
    ("instruments", {"lab instruments", "lab equipment", "equipment"}),
    ("lab_procedures", {"lab techniques"}),
    ("arthropods", {"arthropods", "insecta", "insects"}),
    ("human_figures", {"people", "homo sapiens"}), ("birds", {"birds", "aves"}),
    ("fish", {"fish"}), ("mammals", {"mammalia", "mammals"}),
    ("other_animals", {"animals", "vertebrates"}), ("symbols", {"arrow", "background"}),
]


def _rules(rows):
    return [(key, re.compile(r"\b(?:" + expr + r")\b")) for key, expr in rows]


# Compound names are assessed before their individual words or broad
# collection names. These rules only assign a subject, not experimental
# metadata or a claim that the diagram is scientifically accurate.
_COMPOUNDS = _rules([
    ("compartments", r"chloroplasts?"),
    ("instruments", r"(?:dna|genome|rna) sequencer"),
    ("diagnostics", r"hiv self test|(?:treadmill|arteriosclerosis) test"),
    ("nervous", r"^flyem hemibrain$"),
    # Equipment, consumables, experiments and exam scenes.
    ("labware", r"(?:\d+\s?well )?(?:q?pcr|multiwell) plate|(?:sequencing|microarray) chip|"
     r"bacteria culture (?:cotton swa[bp]|loop)|(?:bacteria|cell) spreader|cell scraper|"
     r"petri dish with hek293|counting chamber|glass slide|reagent bottle|bottle medium|"
     r"(?:burette|funnel|buechnerfunnel|erlenmeyer|measuring ?cylinder|measuring jug|testtube|"
     r"spraybottle|rubber bung|tweezer|wooden clamp|dyetray|mortar|condensers?)"),
    ("instruments", r"lab(?:oratory)? (?:stands?|scissor jack)|q?pcr machine|thermal ?cycler|"
     r"cell culture equipment|electrophoresis chamber|liquid chromatography machine|"
     r"western blot transfer device|protein analysis bio layer interferometry system|"
     r"cell sorter|cyclic voltammetry cell|bunsen burner|pacbiosequencer|cytoflex|"
     r"dissecting scissors|^[wty] maze (?:3d|apparatus)$"),
    ("care_devices", r"ultrasound device|endotracheal tube|cpap machine|baby incubator|"
     r"clinical mri scanner|intravenous drip|ultrasound machine"),
    ("ppe", r"nitrile gloves"),
    ("other_samples", r"blood smear"),
    ("diagnostics", r"colonofiberscopy|colonoscopy|endoscopy|(?:influenza|malaria) test(?:ing)?|"
     r"(?:malaria|hiv) (?:positive|negative)|"
     r"radio isotope inspection|hiv inconclusive|eeg 10 20"),
    ("health_services", r"(?:pre)?counseling\d*|antenatal care visit|doctor patient"),
    ("treatments", r"fixing (?:his|her) arm with a sling|^cpr$"),
    ("lab_procedures", r"taking blood sample|drawing blood|(?:pipette|microscope) (?:operation|observation)|"
     r"clean bench work|working on a clean bench|scientist pipetting|protein purification|"
     r"western blotting|virus titer plaque assay|virus lab research|dilutionseries|"
     r"calcium imaging|patch clamp|^filtration(?: \d+)?$"),
    ("animal_procedures", r"resident intruder assay|rodent recording|running wheel activity test|"
     r"maze behavior design|rat with enlarged head and silicon probes"),
    ("informatics", r"single cell rna seq|differential gene expression|gwas"),
    ("plots", r"tree life prokarytes"),
    ("symbols", r"label for|photo ok (?:en|ja)|^hexagon \w+$"),
    ("settings", r"seminar scenery|hospital setting|pickup truck"),
    # Diseases and body-part names whose surrounding words identify another subject.
    ("conditions", r"aortic dissection|fanconi anemia|asthma|cardiomyopathy|cleft palate|"
     r"arteriovenous malformation|colonic polyposis|dental caries|endometriosis|epicanthus|"
     r"clinodactyly|measles|psoriasis|sarcopenia|tuberous sclerosis|vitiligo|polydactyly"),
    ("medication", r"suppository"),
    ("human_figures", r"using a walker with arm rests"),
    ("activities", r"wash(?:ing)? hands"),
    ("staff", r"researcher making a (?:circle|cross) with arms"),
    ("other_cells", r"protoplasts?"),
    ("botany", r"bird s foot trefoil|rice root anatomy|earthmoss|moss gametophore"),
    ("birds", r"java sparrow|laughingthrush|mute swan|wild turkey"),
    ("fish", r"acanthurus triostegus|amphiprion ocellaris|fathead minnow"),
    ("herpetofauna", r"chinese alligator|eumeces latiscutatus|puerto rican coqui"),
    ("arthropods", r"american dog tick|two spotted cricket expressing gfp|pill bug|"
     r"(?:cotesia kariyai|diaphania indica|eligma narcissus|louse) adult"),
    ("other_animals", r"anemone polyp|japanese sea cucumber|channeled apple snail"),
    ("parasites", r"anclystoma duodenale|bilharzie|echinococcus granulosus"),
    ("fungi", r"powdery mildew|conidia|mycelium|germlings|fungal cells"),
    ("algae", r"chlamydomona cells"),
    ("bacteria", r"mycobacterium tuberculosis|bacteria[12]m(?:plus)?|"
     r"archaea cells|prokaryote cell|mollicutes cells|coryneform bacterias|bacteria with flagellum"),
    ("viruses", r"coronavirus|sars cov \d virion"),
    ("body_parts", r"mushroom bod(?:y|ies)|hippocampus atlas|dorsal hippocampus|prefrontal hippocampus|"
     r"dorsal horn|lateral horn|olfactory system|gut and cns|cerebellar cortex scheme|"
     r"motor cortex circuit scheme|brain spinal cord anterior horn|sagittal section of the breast|"
     r"finger ?tip(?: pads| section)?$|^head$|^silhouette cns$"),
    ("tissues", r"ureteric stalk|epithelial layer|epithelium stratified|egg chamber"),
    # Whole cells, their components and biochemical processes.
    ("development", r"\d+ cells? (?:stage|embryo)|cell stage embryo|zygote|^fetus(?: \d+.*)?$|"
     r"^formation of (?:the nephric duct|ureteric bud)|nephron development|gastrulation|fertilization"),
    ("cell_processes", r"mitotic|centrosome maturation|tumorigenesis|(?:endo|exo|phago)cytosis|"
     r"^cell (?:death|growth)$|er to golgi anterograde transport|ribosome translation|"
     r"platelet aggregation|neutrophil extravasation|generic protein folding|"
     r"endoglucanase degrades cellulose|antibody heavy chain vdj recombination"),
    ("physiology", r"action potential"),
    ("neural_cells", r"olfactory receptor cell|neurone basic drawing"),
    ("immune_cells", r"b cell with igm receptors|^immune cells$"),
    ("blood_cells", r"^blood cells$|myelocyte"),
    ("other_cells", r"^emptycell(?: \d+| 3d \d+| oval| squarerounded(?: portrait)?)$|"
     r"fibrocyte|collecting duct cell|epithelium (?:gobelet )?cell|melanocytes"),
    ("cell_lines", r"cell (?:cho|he la|mdck|s2|sf9|vero)$"),
    ("compartments", r"mitochondrium|endoplasmatic reticulum|^vacuole"),
    ("membranes", r"^(?:nuclear |isolation )?membrane$|gram (?:positive|negative) bacteria cell wall"),
    ("subcellular", r"microtubule|cell (?:actine|intermediate) filament|desmosome|"
     r"(?:gap|tight) junction|synapse|stereocilia|biocondensate"),
    ("receptors", r"classes of gpcrs|ionic channels|^cd4$"),
    ("nucleic_acids", r"u7snrna|aauuu sequence|aug start codon|polyadenylate|2 5 oligoadenylate"),
    ("proteins", r"laminin network|alpha helix|coiled coil|random coil|kinesin|myoglobin|"
     r"troponin|rubisco|mitochondrial chaperonin|proteoglycan|atp synthase|"
     r"^sars cov \d spike|^(?:zfn|talen|crispr cas9)(?: blue| orange| pink)?$"),
    ("chemicals", r"^ions \w+$|^lipid \w+$|^phospholipid$|jasplakinolide"),
    ("unclassified", r"^christophe leterrier$|^pet$|^phw30 orig$|^calcium store (?:open|closed)$|"
     r"^counting raster$|^isolation$|^endocrine organ$"),
])


_BEFORE_TERMS = _rules([
    ("human_figures", r"teacher making a (?:circle|cross) with arms"),
    ("staff", r"hair person in lab coat"),
    ("human_figures", r"hair person|person in hat"),
    ("symbols", r"health worker form"),
    ("health_services", r"examination scene"),
    ("clinical_imaging", r"^(?!thyroid ultrasound|ultrasound examination).*ultrasound"),
    ("diagnostics", r"^(?!clinical examination).*examination"),
    ("animal_procedures", r"three chambers test|pheromone (?:fail|success)|embryo gene injection"),
    ("development", r"embryo comma stage|embryo \d+ cells? stage|\d+ fold stage"),
    ("animal_procedures", r"tail suspension|rotarod test|forced swim|open field test|light dark test|"
     r"operant conditioning|novel tank test|icsi|insemination|in vivo techniques"),
    ("fluid_samples", r"peripheral blood|blood bag|blood drop|plasma sample|血浆|semen straw"),
    ("lab_procedures", r"chromatography|cryopreservation|inoculation|optogenetics|fractionation|"
     r"extracellular recording|neural recordings|flow cytometry|facs|qpcr"),
    ("lab_procedures", r"biochemical test|using a centrifuge|desktop centrifuge (?:female|male)|"
     r"cell counting|cell sorting|transfection|western blot|sequencing|electrophoresis|"
     r"blood sampling|dissection|microinjection|immunostaining|extraction|culturing"),
    ("clinical_imaging", r"echocardiography|mammography|radiography"),
    ("diagnostics", r"exercise testing|electrocardiography|cardiogram|cytology|screening|biopsy|electromyography"),
    ("care_devices", r"dialysis machine|mri system|hearing aid|stent|inhaler|cochlear implant|catheter"),
    ("treatments", r"dialysis|acupuncture|catheterization|surgery|vaccination|treatment|therapy"),
    ("labware", r"culture (?:plate|flask)|centrifuge rotor|centrifuge bucket|pipette stand"),
    ("instruments", r"electrode|neural probe|objective|utah array|homecage|fed3|atumsem|ferrule"),
    ("instruments", r"genomesequencer\d+|clean bench|colorimeter|sonicator|hplc|dry baths|"
     r"fibsem|gcibsem|sstem|sbem|illumina hi seq|optical microscope|electron microscope"),
    ("labware", r"vials?|pipett?e tips?|(?:centrifuge|eppendorf|microcentrifuge) tube rack|falcon|"
     r"fluores?cent bead|fluoresent bead|aluminium block|cryo em grid"),
    ("care_devices", r"pulse oximeter|perfus[io]+n (?:bag|bottle|stand)|infusion bag|"
     r"oral dropper|implant|nebulizer|micro needles|contact lens|colposcope"),
    ("ppe", r"ppe|protective equipment|goggles|surgical mask"),
    ("other_samples", r"tissue sample|sample of tissue|biopsy sample|swab sample"),
    ("membranes", r"cell membrane|plasma membrane|membrane (?:protein|receptor) complex"),
    ("proteins", r"cell adhesion molecule|(?:red blood cell|cell) surface protein"),
    ("receptors", r"receptors?|transporters?|ion channel"),
    ("nucleic_acids", r"structural abnormality|mt [a-z0-9]+|chromosomal|chromosomewith|isochromosome|alleles?|amplicons?|"
     r"rnai|intron|heterochromatin|chromatid"),
    ("other_cells", r"^(?:main cell stomach wall|cell in tissue)$"),
    ("proteins", r"proteins?|peptide|enzyme|kinase|polymerase"),
    ("membranes", r"lipid bilayer|vesicles?|phospholipid bilayer"),
    ("tissues", r"organoids?|epithelium|lobule|acinus|tissues?|alveol(?:us|i)|nephron|"
     r"cartilage|hair follicle|villus|duct|islets?|loop of henle"),
    ("cell_lines", r"hek ?293|hela|vero cell|c2c12|cell line"),
])
_AFTER_TERMS = _rules([
    ("tumor_cells", r"(?:cancer|tumou?r|carcinoma|melanoma|leukemia).+cells?"),
    ("labware", r"tubes?|microtubes?|ampoule|laboratory glassware|standard tips"),
    ("blood_cells", r"reticulocyte|proerythroblast|erythroblast|megakaryoblast|monoblast|myeloblast|plasmablast|"
     r"mylocyte|promylocyte|prohemocyte|oenocytoide"),
    ("other_cells", r"enterocyte|podocyte|pneumocyte|ovum|human egg|myotube"),
    ("other_cells", r"cells?|oocytes?|sperm|spermatozoa|adipocyte|osteoblast|osteoclast|"
     r"keratinocyte|chondrocyte|myocyte|blastomere"),
    ("nucleic_acids", r"[a-z]*[dr]na|nucleotides?|genes?|genome|chromatin"),
    ("proteins", r"immunoglobulin|integrin|cytokine|antigen|interleukin|histone|collagen|"
     r"hemoglobin|insulin|igg|igm|iga|mhc|actin|tubulin"),
    ("proteins", r"myosin|mhc[12]|ig [adegm]|fibrin|immuneglobuline|lipoprotein|keratin|"
     r"hdl|ldl|vldl|idl|chylomicrons?|gfp|nlrp3|exonuclease"),
    ("chemicals", r"atp|gtp|adenosine|linolenic acid|triglyceride"),
    ("chemicals", r"metabolites?|hydrogel|nanoparticle|cholesterol|maltose|sucrose|glutamate|"
     r"haem|lactose|fructose|urea|metformin|camp|cgmp|cellulose|caffeine|cannabidiol|benzene|"
     r"ganglioside|palmitic acid|triacylglyceride|tryptophan|bafilomycin|berberine|"
     r"carbon monoxide|brefeldin|shikonin|cytochalisin|pyridazinones"),
    ("tumors", r"tumou?rs?|cancer|polyp|metastasis|melanoma|adenoma|carcinoma|lymphoma|leukemia"),
    ("arthropods", r"yellow fever mosquito|copidosoma floridanum|silkmoth|moth adult|"
     r"stonefly|swallowtail|book lice|liposcelis|markedsilkworm|dobsonfly|springtail"),
    ("conditions", r"syndrome|disease|infection|pain|fever|rash|pneumonia|colitis|fibrosis|"
     r"hypertension|diabetes|coughing|vomiting|tuberculosis|adenomyosis"),
    ("medication", r"medicin[ea]|drugs?|pill|capsule|syrup|lotion|ointment|injectable|pessary"),
    ("conditions", r"pneumothorax|sinusitis|pulmonary embol(?:ism|sim)|stanford [ab] debakey"),
    ("conditions", r"apnea|oedema|edema|lithiasis|bronchitis|emphysema|macular degeneration|hernia|"
     r"ulcer|fibroids|calculi|cataract|glaucoma|hematoma|retinopathy|cough|hepatomegaly|"
     r"hemorrhoids|conjunctivitis|cirrhosis|coloboma|deaf|candidiasis|schistosomiasis|dolichocephaly"),
    ("development", r"embryos?|embryonic|blastula|morula|gastrula|blastcyst|blastocyst|"
     r"fertilized egg|fertilised egg|somite stage|fold stage"),
    ("cell_processes", r"meiosis|meiotic|mitosis|apoptosis|coagulation|angiogenesis|hematopoesis|"
     r"recombination|translocation|annealing|axonal transport|gene expression"),
    ("physiology", r"diastole|systole|bile secretion|blood flow|bloodstream|cardiac cycle|"
     r"peristalsis|gas exchange|breathing|heartbeat|circulation|optical pathway"),
    ("vessels", r"vene valve|vascular|arterial|venous|arteriole|venule|lymph(?:atic)? vessels?"),
    ("tissues", r"gland|medulla|villi|airway|bronchus|bronchiole|bronchial tree|epidermis|dermal|"
     r"epidermal|retina|stria vascularis|pulp|marrow|corpuscle|crypt of lieberkuhn|germinal center|"
     r"extracellular matrix|stomach wall|corti organ|endocrine pancreas|intestinal cross section"),
    ("musculoskeletal", r"pelvis|radius and ulna|joints?|ligaments?|musculature|skelton|"
     r"scapula|femoris|myofibril|tendon"),
    ("tissues", r"immune synapse|placenta cellular cross section|taste buds|papillae|bronchi"),
    ("subcellular", r"axoneme|flagellum|sarcomere|sarcoplasmatic reticulum"),
    ("body_parts", r"earlobe|vocal chord|nail|sinus|sinuses|basal ganglia|nervous system|limbic system|"
     r"lymphatic system|anatomical illustration|nasal cavity|oral cavity|tracheal|"
     r"corpus callosum|cerebellum|cerebrum|brainstem|olfactory bulb|genitourinary system"),
    ("musculoskeletal", r"muscles?|bones?|skull|skeleton|vertebrae?|spine|femur"),
    ("body_parts", r"anatomy|tract|reproductive system|digestive system|nose|mouth|ears?|hands?|"
     r"legs?|arms?|feet|foot|teeth|tooth|vagina|vulva|vocal cord|nerve"),
    ("instruments", r"centrigfuge|autoclave|mixer|shaker|spectrometer|sequencer|cytometer|"
     r"freezer|refrigerator|thermocycler|scanner|apparatus|machine|balance"),
    ("lab_procedures", r"pcr|injection|electroporation|transduction|dilution"),
    ("staff", r"lab coat|scientist|doctor|researcher|nurse|technician|physician"),
    ("plots", r"plot|chart|graph|heat ?map|histogram|diagram"),
    ("informatics", r"computer|laptop|algorithm|network|database|data|analysis|microarray|"
     r"genomics|omics|sequencing data|survey"),
    ("informatics", r"servers?|supercomputer|aligned sequences|sequence reads|sequence alignment|"
     r"genotyping array|chip seq|phylogenetic tree|genetic information"),
    ("symbols", r"arrows?|check mark|cross mark|bracket|thought bubble|lightning bolt|genetic information|"
     r"blood type|icon|logo|label for|photo(?:ok|ng)|sns|togopic|axes"),
    ("settings", r"laboratory|city|cityscape|air travel"),
    ("objects", r"book|articles?|magnifier|check list|scissors"),
    ("activities", r"cyclist|smoking|running|walking|jumping|hiking"),
    ("viruses", r"hcmv|denv|virion|sars cov 1|\w*virus(?:es)?|viral|sars cov 2|hiv|influenza"),
    ("bacteria", r"bacteri(?:a|al|um)|bacillus|staphylococcus|salmonella|streptococcus|cyanobacterium"),
    ("bacteria", r"clostridium|corynebacterium|bifidobacterium|cyanobacteria|pseudomonas|"
     r"borrelia|spirochete|enterobacteria|listeria"),
    ("other_microbes", r"perkinsus|microbe|microbiota|pathogen"),
    ("fungi", r"yarrowia|ustilago|saccharomyces|schizosaccharomyces|aspergillus|agaricus|fungus|fungi|yeast|mushroom|mold|neurospora|candida|penicillium|monascus"),
    ("algae", r"(?:micro)?alga(?:e)?|diatom|seaweed"),
    ("algae", r"phaeodactylum|tetraselmis|nannochloropsis|chlorella|isochrysis|porphyra|symbiodinium|"
     r"bathycoccus|micromonas|amorphochlora|ostreococcus|euglena|volvox|dinoflagellate|picoplankton|diatoms|chlamydomonas|scenedesmus|closterium"),
    ("botany", r"ginkgo|arabidopsis|medicago|nandina|flower|commelina|thale cress"),
    ("food", r"strawberry|carrot|potato|spinach|green pepper|cucumber|eggplant|apple|food pellets|coffee"),
    ("parasites", r"naegleria|salpingoeca|abeoforma|bodo saltans|giardia|sphaeroforma|"
     r"diplonema|dinenympha|hexamastix|actinophrys|stentor|pyrsonympha|teranympha"),
    ("parasites", r"fluke|schistosoma|protist|protozoan?|leishmania|ookinete|toxoplasma|"
     r"paramecium|tetrahymena|dictyostelium|monosiga|entamoeba|enterobius|fasciola|"
     r"trypanosome|malaria|choanoflagellate|flagellate|slipper animalcule"),
    ("parasites", r"amoeba|amoeboflagellate|parasite|plasmodium|trypanosoma|ciliate"),
    ("arthropods", r"skimmer|antlion|firefly|snakefly|cicada|weevil|termite|mecopteran|locust|"
     r"pedetontus|chrysodeixis|aphid|plautia|thrips|frankliniella|catapillar|caterpillar|"
     r"mantis|tenodera|mayfly|diplurans|earwig|thysanoplusia|web spinner|strepsiptera|"
     r"beetles|notoptera|telsontail|hornet|west wind gladiator|silverfish|meteorus|"
     r"whitefly|leafhopper|prawn"),
    ("arthropods", r"aedes|americancockroach|sitobion|fly|flies|insect|cricket|mite|spider|beetle|larva|bee|ant|wasp|butterfly|"
     r"crab|shrimp|pupa|silkworm|moth|cockroach|feedingtick"),
    ("fish", r"dogfish|fish|medaka|salmon|shark|goldfish|teleost"),
    ("birds", r"crow|bird|chicken|chick|duck|zebra finch|pigeon"),
    ("herpetofauna", r"frog|xenopus|lizard|turtle|salamander|axolotl|snake|tadpole"),
    ("fish", r"ghostshark|lamprey|coelacanth|carp|eel|mackerel|tuna|trout|manta|pufferfish|goby"),
    ("herpetofauna", r"anolis|varanus|anole|newt|chameleon|cobra|python|iguana|toad"),
    ("rodents", r"squirrel|gerbil|nutria"),
    ("mammals", r"alpaca|tarsier|macaca|pan troglodytes|carlito syrichta|callithrix|sus scrofa|microcebus"),
    ("mammals", r"marmoset|bat|horse|cow|cat|dog|sheep|goat|dolphin|elephant|chimpanzee|cattle"),
    ("other_animals", r"nematode|worm|c elegans|caenorhabditis|jellyfish|sea squirt|coral|sponge|snail"),
    ("other_animals", r"hediste|planaria|aplysia|clytia|exaiptasia|hofstenia|hypsibius|mnemiopsis|nematostella|"
     r"pristionchus|schmidtea|metacrinus|orthoceras|ammonite|acropora|spongia|styela|"
     r"cladonema|acusta|edmontosaurus|anemone|hydra|hydrozoan|sea walnut|tardigrade|planarian|sea urchins?|"
     r"oyster|mussel|squid|octopus|clam|sea hare|sea cucumber|scallop|leech|earthworm|"
     r"moon jelly|nautilus|tunicates|trilobite|gardenslug|ciona|bipalium|nematodes?|reconstruction|"
     r"brachiosaurus|stegosaurus|pteranodon|triceratops|tyrannosaurus"),
    ("human_figures", r"homo sapiens|women|male|female|woman|man|person|people|patient|child|baby|boy|girl|human body|"
     r"children|adult|pregnant|couple|worker|elderly"),
])


@lru_cache(maxsize=16384)
def _subject(title, source, upstream, tags):
    def title_only(category):
        return (category, title, ""), "title"

    if not title and source == "togo" and {"argiope amoena", "arachnids"} <= tags:
        return ("arthropods", "argiope amoena", ""), "provider subject tag"
    if title in {"", "not specified", "unknown", "untitled"}:
        return ("unclassified", "", ""), "missing title"
    if source == "healthicons" and title == "arm circumference":
        return _TERMS["arm"], "subject phrase"
    if source == "healthicons" and upstream in {"specialties", "symbols", "typography", "shapes", "places"}:
        return (_HEALTH[upstream], title, ""), "provider category"
    organ = _organ(title)
    if organ:
        return organ, "organ title"
    if source == "healthicons" and title == "liver alt" and "organ" in tags:
        return _ORGANS["liver"], "organ title"
    if source == "nih-bioart" and title == "gradient" and "heatmap" in tags:
        return title_only("plots")
    if source == "scisvg" and title == "layers":
        return title_only("symbols")
    if source == "bioicons" and upstream == "chemistry" and re.match(r"(?:brown )?bottles?\b", title):
        return title_only("labware")
    if source == "bioicons" and title == "mousekidney cystic sagittal":
        return ("urinary", "cystic kidney", "囊性肾"), "organ title"
    if title == "kidneys and adrenal glands":
        return ("urinary", title, "肾脏与肾上腺"), "organ title"
    if title in {"trachea and bronchial tree", "trachea bronchi"}:
        return ("respiratory", "trachea and bronchi", "气管与支气管"), "organ title"
    if title == "hippocampus and prefrontal cortex in rat s brain":
        return title_only("body_parts")
    if re.fullmatch(r"(?:adult hooded |adult |obese )?(?:rat|mouse) (?:walking|running)", title):
        return _ANIMALS[_SPECIES.search(title)[0]], "species title"
    for category, pattern in _COMPOUNDS:
        if pattern.search(title):
            if category == "unclassified":
                return ("unclassified", title, ""), "pending subject review"
            return title_only(category)
    if source == "bioicons" and upstream == "imaging" and re.match(r"spectral (?:ami|aura|lago)\b", title):
        return title_only("instruments")
    animal = _SPECIES.search(title)
    if animal:
        # An animal name can qualify an instrument, a scene or an isolated
        # body part. Keep it as context rather than a whole-animal match.
        if re.search(r"\b(injection|surgery|gavage|sampling|dissection|dissected|experiment|"
                     r"restraint|maze|conditioning|open field|lever|on a disk|"
                     r"with an imaging objective|on a running wheel|with headcap)\b", title):
            return title_only("animal_procedures")
        if re.search(r"\b(embryoearly|embryolate|unfertilized egg)\b", title):
            return title_only("development")
        if re.search(r"\b(?:mouse|rat|mice) (?:cns|head)\b", title):
            return title_only("body_parts")
        if re.fullmatch(r"(?:obese )?(?:(?:running|walking) (?:mouse|rat)|(?:mouse|rat) (?:running|walking))", title):
            return _ANIMALS[animal[0]], "species title"
    if title in _TERMS:
        return _TERMS[title], "subject phrase"
    if title == "hair":
        return title_only("body_parts")
    for category, pattern in _BEFORE_TERMS:
        if pattern.search(title):
            return title_only(category)
    named = _NAMED.search(title)
    if named:
        return _TERMS[named[0]], "subject phrase"
    for category, pattern in _AFTER_TERMS:
        if pattern.search(title):
            if category in {"human_figures", "arthropods"} and animal:
                break
            return title_only(category)
    if animal:
        return _ANIMALS[animal[0]], "species title"
    if source == "healthicons" and upstream in _HEALTH:
        return (_HEALTH[upstream], title, ""), "provider category"
    if source == "bioicons" and upstream in _BIO:
        return (_BIO[upstream], title, ""), "provider category"
    if source == "lab-equipment":
        return ("instruments", title, ""), "equipment collection"
    if source == "swissbiopics":
        return ("other_cells", title, ""), "cell collection"
    if source == "scidraw":
        category = {"cell": "other_cells", "human": "human_figures", "mouse": "rodents",
                    "rat": "rodents", "bird": "birds", "fish": "fish", "drosophila": "arthropods"}.get(upstream)
        if category:
            return (category, title, ""), "provider category"
    if source in {"nih-bioart", "togo", "reactome"}:
        for category, keys in _TAG_GROUPS:
            if tags.intersection(keys):
                return (category, title, ""), "provider subject tag"
    return ("unclassified", title, ""), "pending subject review"


def classify(record: dict) -> dict:
    """Return one primary leaf. Context is for related search only."""
    raw_title = str(record.get("title") or "")
    if record.get("source") == "arcadia":
        raw_title = raw_title.rsplit(" — ", 1)[0]
    title = _norm(raw_title)
    tags = frozenset(_norm(t) for t in record.get("tags") or [])
    if record.get("source") == "nih-bioart" and title == "gradient" and "heatmap" in _norm(record.get("description")):
        tags = tags | {"heatmap"}
    source = record.get("source")
    upstream = _norm(record.get("upstream_category"))
    binding = (record.get("sha256"), record.get("preview_sha256"))
    if binding in REVIEWED:
        category, name = REVIEWED[binding]
        zh = (_TERMS.get(name) or _ANIMALS[name])[2]
        basis = "reviewed file and preview"
    elif binding in PROVIDER_TITLES and title == _norm(PROVIDER_TITLES[binding][0]):
        # Recover a missing subject only from the same file's explicit title.
        title = _norm(PROVIDER_TITLES[binding][1])
        (category, name, zh), _ = _subject(title, source, upstream, tags)
        basis = "matching file provenance"
    else:
        (category, name, zh), basis = _subject(title, source, upstream, tags)
    related = {_ORGANS[m[0]][1] for m in _PART.finditer(title)}
    if category in {"instruments", "animal_procedures", "development", "body_parts", "tissues",
                    "cell_lines", "musculoskeletal", "nervous", "reproductive"}:
        for animal in _SPECIES.finditer(title):
            related.add(_ANIMALS[animal[0]][1])
    if name in _CONTEXT:
        related.add(_CONTEXT[name])
    if name.endswith(" t cell"):
        related.add("t cell")
    if category in {"food", "objects"}:
        related.clear()
    related.discard(name)
    return dict(category=category, object=name, zh=zh, related=sorted(related),
                style=_style(record, tags, binding), basis=basis)
