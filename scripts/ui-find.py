"""Tìm phần tử trên màn hình Android (bản dump của uiautomator) theo chữ / nhãn trợ năng.

Dùng: python3 scripts/ui-find.py '<regex khớp "text|content-desc">' ui.xml
In ra toạ độ tâm "x y" của phần tử đầu tiên khớp; không thấy thì thoát mã 1.
"""
import re
import sys
import xml.etree.ElementTree as ET

pattern = re.compile(sys.argv[1])
try:
    root = ET.parse(sys.argv[2]).getroot()
except Exception:
    sys.exit(1)
for node in root.iter("node"):
    label = (node.get("text") or "") + "|" + (node.get("content-desc") or "")
    if pattern.search(label) and node.get("enabled") != "false":
        nums = re.findall(r"\d+", node.get("bounds", ""))
        if len(nums) == 4:
            x1, y1, x2, y2 = map(int, nums)
            print((x1 + x2) // 2, (y1 + y2) // 2)
            sys.exit(0)
sys.exit(1)
