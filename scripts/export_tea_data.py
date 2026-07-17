"""Export the maintained tea workbook into the frontend's stable JSON contract."""

from __future__ import annotations

import json
import re
from pathlib import Path

from openpyxl import load_workbook


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data/raw/中国茶叶地图_品牌价格补充版.xlsx"
TARGET = ROOT / "src/data/teas.json"

PROVINCE_SLUGS = {
    "浙江": "zhejiang",
    "安徽": "anhui",
    "江苏": "jiangsu",
    "江西": "jiangxi",
    "湖北": "hubei",
    "湖南": "hunan",
    "福建": "fujian",
    "广东": "guangdong",
    "广西": "guangxi",
    "海南": "hainan",
    "云南": "yunnan",
    "贵州": "guizhou",
    "四川": "sichuan",
    "重庆": "chongqing",
    "河南": "henan",
    "陕西": "shaanxi",
    "山东": "shandong",
    "甘肃": "gansu",
    "西藏": "xizang",
    "台湾": "taiwan",
}


def normalize_category(value: str) -> str:
    if any(word in value for word in ("普洱", "后发酵", "黑茶", "砖茶", "紧压茶")):
        return "黑茶"
    if "乌龙" in value:
        return "乌龙茶"
    if value.startswith("白茶"):
        return "白茶"
    if "黄茶" in value:
        return "黄茶"
    if "再加工" in value:
        return "再加工茶"
    if value.startswith("红茶"):
        return "红茶"
    return "绿茶"


def split_values(value: str | None) -> list[str]:
    if not value:
        return []
    return [part.strip() for part in re.split(r"[；;]", value) if part.strip()]


def fame_value(value: str) -> str:
    if "全国高知名" in value:
        return "全国高知名"
    if "区域强牌" in value:
        return "区域强牌"
    return "小众探索"


def main() -> None:
    workbook = load_workbook(SOURCE, read_only=True, data_only=True)
    sheet = workbook["茶款索引"]
    headers = [str(value) for value in next(sheet.iter_rows(min_row=4, max_row=4, values_only=True))]
    rows = []
    province_counts: dict[str, int] = {}

    for values in sheet.iter_rows(min_row=5, values_only=True):
        record = dict(zip(headers, values))
        province = str(record["省份/地区"])
        province_counts[province] = province_counts.get(province, 0) + 1
        sequence = province_counts[province]
        region = str(record["大产区/城市"])
        node = str(record["核心县域/节点"])
        rows.append(
            {
                "id": f"{PROVINCE_SLUGS[province]}-{sequence:02d}",
                "name": str(record["茶名"]),
                "provinceId": PROVINCE_SLUGS[province],
                "province": province,
                "recognitionRegion": f"{province} · {region}",
                "regionPath": [province, region, node],
                "majorTeaArea": str(record["主要茶区"]),
                "category": normalize_category(str(record["茶类"])),
                "categoryOriginal": str(record["茶类"]),
                "level": str(record["层级"]),
                "fame": fame_value(str(record["知名度标记"])),
                "exploration": str(record["探索角色"]),
                "flavorSummary": str(record["为什么值得试"]),
                "boundary": str(record["产区/商业边界提示"]),
                "brands": split_values(record["代表品牌 / 标杆产品"]),
                "brandRole": record["品牌代表性"],
                "priceMin": int(record["常见斤价下限"]),
                "priceMax": int(record["常见斤价上限"]),
                "priceNote": str(record["价格口径"]),
                "sourceUrls": split_values(record["初步核验来源"]),
                "commercialSourceUrls": split_values(record["品牌 / 价格核验来源"]),
                "originNote": None,
            }
        )

    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"exported {len(rows)} teas across {len(province_counts)} provinces to {TARGET}")


if __name__ == "__main__":
    main()
