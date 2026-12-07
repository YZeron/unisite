with open(r"data\Universities List.xlsx", "rb") as f:
    head = f.read(16)
print("Первые байты:", head)

import os
print("Размер:", os.path.getsize(r"data\Universities List.xlsx"), "байт")
