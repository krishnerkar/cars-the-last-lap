"""Paint chart. Numbers and positions track the opening scoreboard and the cars
visible at the flag, on the bank and in the pileup."""

from spec import *

# Racing number, side title, sponsor card, base, livery, wheels, number, iris
field = [
    (8, "Dale Jr.", 32, "cd151e", "fafafa", "201c2a", "ffffff", "938052"),
    (70, "Gasprin", 15, "204fc2", "f4da0a", "203384", "fcf520", "469086"),
    (74, "Sidewall Shine", 24, "ffcf00", "181d27", "202031", "ffffff", "366697"),
    (80, "Gask-Its", 21, "1372d1", "f1d80e", "0d4699", "1684f5", "2262ac"),
    (93, "Spare Mint", 28, "3cc9b8", "137d7a", "8cc8b9", "fcfffd", "9b683a"),
    (64, "RPM", 5, "fcd704", "133494", "173486", "00569b", "3284c6"),
    (84, "Mac", 33, "eeeef7", "cacbd6", "cacbd1", "919198", "5b779b"),
    (63, "Transberry Juice", 18, "6c18bc", "2f085c", "5325a7", "fbd414", "5c8c67"),
    (52, "Leak Less", 3, "fed800", "16151b", "d6b209", "fafbdd", "996931"),
    (56, "Fiber Fuel", 6, "ffb900", "f9f7f1", "242034", "fff7df", "528bbb"),
    (33, "Mood Springs", 0, "203393", "222350", "2b354f", "e5f3fb", "6b3727"),
    (68, "N₂O Cola", 34, "572e9f", "99e137", "452383", "ffffff", "467f57"),
    (90, "Bumper Save", 35, "0094c2", "ed3947", "295ea3", "e11412", "80401e"),
    (28, "Nitroade", 14, "272126", "e65012", "1c1920", "f29439", "765627"),
    (61, "Vitoline", 10, "48a934", "0d581b", "2c742f", "ffffff", "507461"),
    (92, "Sputter Stop", 20, "1799a8", "883435", "22252c", "fffede", "538cb7"),
    (35, "Tank Coat", 19, "ed176b", "ec4a7d", "f4e0cb", "ffffff", "622810"),
    (39, "Re-Volting", 11, "e20c0d", "2d292c", "272632", "ffffff", "568d8f"),
    (123, "No Stall", 1, "bd081d", "23202c", "18181e", "fff4e9", "34598e"),
    (76, "Vinyl Toupee", 30, "c579ac", "fff5a8", "c39bb3", "faf1d4", "4681a1"),
    (58, "Octane Gain", 8, "ef811c", "232025", "242329", "fffdef", "713417"),
    (36, "View Zeen", 16, "136699", "5bc5e0", "232329", "ffffff", "506678"),
    (4, "Tow Cap", 25, "5d359d", "ffffff", "563479", "ffffff", "498cac"),
    (101, "Tach-O-Mint", 29, "9e5424", "eee2c1", "e8aa63", "eb1d23", "4a814f"),
    (82, "Shiny Wax", 9, "edda12", "87b400", "63891e", "fff8eb", "447485"),
    (34, "Trunk Fresh", 12, "212026", "b6d328", "2b2a2b", "bae63a", "965334"),
    (73, "Rev N Go", 36, "0079bb", "f8de39", "244768", "ffe028", "7a3a2c"),
    (79, "Retread", 22, "7459aa", "eceff1", "745bab", "ffffff", "624420"),
    (54, "Faux Wheel Drive", 23, "ac7942", "b9a36b", "4e4033", "fff3ec", "885524"),
    (51, "Easy Idle", 7, "82cce3", "f4f8f2", "27608f", "101959", "5086ac"),
    (117, "Lil’ Torquey Pistons", 2, "2484d4", "ecf4fd", "386ab9", "f7f7f2", "76402e"),
    (48, "Clutch Aid", 4, "139b9d", "26ac6c", "0a5c52", "fbffff", "3a7255"),
    (45, "Breathe Mint", 26, "3543a7", "8ee4ff", "2c4288", "ffffff", "875326"),
]
PACK = []
cards = {}
fleet = {}
for i, (n, name, idx, body, stripes, rim, num, eye) in enumerate(field):
    d = n % 3
    len0 = [4.707, 4.812, 4.843][d]
    car = Car(
        n,
        name,
        len0,
        1.041,
        2.79,
        0.421,
        0.164,
        0.407,
        -1.469,
        0.85,
        1.467 + 0.048 * (d - 1),
        name,
        body,
        "212337",
        rim,
        eye,
    )
    PACK.append(car)
    cards[n] = idx
    fleet[n] = (body, stripes, rim, num, eye)
allcars = {c.no: c for c in CAST + PACK}
GRIDS = [43, 95, 86] + [m[0] for m in field]
