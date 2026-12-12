"""Inspect the exported tiles with Python and Pillow."""
from pathlib import Path
import unittest

from PIL import Image

TILES = Path(__file__).resolve().parents[2] / "public" / "tiles"


def tile(key):
    with Image.open(TILES / f"{key}.png") as png:
        return png.convert("RGBA")


class GroundTiles(unittest.TestCase):
    def test_grass_and_water_compose_without_background_bleed(self):
        keys = ["grass_0", "grass_1", "grass_2", "water_0", "water_1"]
        for key in keys:
            with self.subTest(key=key):
                image = tile(key)
                self.assertEqual(image.size, (64, 32))
                self.assertEqual(image.getpixel((3, 3))[3], 0)
                canvas = Image.new("RGBA", (256, 128))
                for u in range(3):
                    for v in range(3):
                        canvas.alpha_composite(image, (96 + (u - v) * 32, (u + v) * 16))
                self.assertEqual(canvas.getchannel("A").crop((97, 33, 158, 63)).getextrema(), (255, 255))

    def test_road_and_bridge_arms_meet_the_declared_edges(self):
        # 遮罩依 N、E、S、W 排列，測點位於相鄰兩格共用的斜邊兩側。
        directions = [
            (1, (47, 8), (-2, 1)),
            (2, (47, 23), (-2, -1)),
            (4, (16, 23), (2, -1)),
            (8, (16, 8), (2, 1)),
        ]
        for prefix in ["road", "bridge"]:
            for mask in range(16):
                with self.subTest(prefix=prefix, mask=mask):
                    image = tile(f"{prefix}_{mask}")
                    self.assertEqual(image.size, (64, 32))
                    self.assertEqual(image.getpixel((3, 3))[3], 0)
                    for bit, (x, y), (dx, dy) in directions:
                        alpha = [image.getpixel((x + dx * step, y + dy * step))[3] for step in (0, 1, 2)]
                        if mask & bit:
                            self.assertEqual(alpha, [255, 255, 255])
                        else:
                            self.assertEqual(alpha[0], 0)

    def test_zoning_lots_and_overlays_preserve_the_placement_anchor(self):
        for zone in "rcio":
            with self.subTest(zone=zone):
                image = tile(f"zone_{zone}")
                self.assertEqual(image.size, (64, 32))
                self.assertEqual(image.getpixel((0, 0))[3], 0)
                self.assertEqual(image.getpixel((32, 16))[3], 255)

        flames = [tile(f"flame_{frame}") for frame in range(2)]
        self.assertNotEqual(flames[0].tobytes(), flames[1].tobytes())
        for flame in flames:
            self.assertEqual(flame.size[0], 64)
            self.assertGreaterEqual(flame.getbbox()[3], flame.height - 15)
            self.assertLessEqual(flame.getbbox()[3], flame.height - 8)

        sick = tile("sick")
        left, top, right, bottom = sick.getbbox()
        self.assertEqual(sick.size[0], 64)
        self.assertGreaterEqual(right - left, 22)
        self.assertLessEqual(sick.height - bottom, 1)


if __name__ == "__main__":
    unittest.main()
