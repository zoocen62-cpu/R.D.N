"""Physical sign classification using the Road Traffic Act enforcement rule, Table 6."""

import re
import unicodedata

# The dataset excludes road markings. Unknown institutional numbers are kept.
SAFETY_RULES = {
    "unprotected_left": ({"329"}, r"비보호좌회전"),
    "merge": ({"107", "108"}, r"합류"),
    "lane_reduction": (set(), r"차로(?:수)?(?:감소|줄어)|차선(?:수)?감소|차로없어짐"),
    "sharp_curve": (set(), r"급커브|급곡선|급굽이"),
    "speed_limit": ({"224"}, r"최고속도제한|제한속도|속도제한"),
    "no_left": ({"214"}, r"좌회전금지"),
    "no_uturn": ({"216"}, r"(?:유턴|u턴|u-turn|회차)금지"),
    "child_protection": ({"133", "324", "429"}, r"어린이보호|스쿨존"),
}


def compact(value):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", value or "")).casefold()


def safety_classifications(code, description):
    codes = set(re.findall(r"(?<![\w])\d+(?![\w])", compact(code)))
    text = compact(description)
    compound = bool(re.search(r"[+;,/·]|및", text))
    known_codes = set().union(*(codes_for_type for codes_for_type, _ in SAFETY_RULES.values()))
    matches = []
    for kind, (official_codes, pattern) in SAFETY_RULES.items():
        code_match = bool(official_codes & codes)
        description_match = bool(re.search(pattern, text))
        if not code_match and not description_match:
            continue
        if code_match and description_match:
            # A conflicting description must not turn permission into a prohibition.
            conflict = kind == "unprotected_left" and bool(re.search(r"비보호좌회전(?:표지)?(?:금지|불가)", text))
            status = "conflict" if conflict else "code_and_description"
        elif code_match:
            status = "code_only" if not text else "description_not_confirmed"
        elif not official_codes or compound or not codes:
            status = "description_only"
        else:
            status = "code_conflict" if codes & known_codes else "unmapped_code"
        matches.append((kind, status))
    return matches


def direction_type(value):
    name = compact(value)
    if "분기점표지" in name:
        return "junction"
    if "도로명예고표지" in name:
        return "road_name_advance"
    if "도로명표지" in name:
        return "road_name"
    if re.search(r"방향(?:\d+차)?예고표지|출구(?:점)?예고표지", name):
        return "advance_direction"
    if "방향표지" in name or "출구점표지" in name:
        return "direction"
    return "unclassified" if not name or name == "미분류" else "other_documented_label"
