param(
    [string]$OutPreview = "d:\work\apple\preview\sprites",
    [string]$OutCocosTex = "d:\work\apple\abyss-extraction\assets\textures\sprites",
    [string]$OutCocosRes = "d:\work\apple\abyss-extraction\assets\resources\sprites"
)

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Path $OutPreview -Force | Out-Null
New-Item -ItemType Directory -Path $OutCocosTex -Force | Out-Null
New-Item -ItemType Directory -Path $OutCocosRes -Force | Out-Null

$csCode = @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class GothicSpritePainter {
    private static Color Hex(string h, int a = 255) {
        h = h.TrimStart('#');
        int r = Convert.ToInt32(h.Substring(0, 2), 16);
        int g = Convert.ToInt32(h.Substring(2, 2), 16);
        int b = Convert.ToInt32(h.Substring(4, 2), 16);
        return Color.FromArgb(a, r, g, b);
    }

    private static Pen Ink(float w = 5f, int a = 255) {
        var p = new Pen(Color.FromArgb(a, 10, 7, 14), w);
        p.LineJoin = LineJoin.Round;
        p.StartCap = LineCap.Round;
        p.EndCap = LineCap.Round;
        return p;
    }

    private static void DrawGlow(Graphics g, float cx, float cy, float rx, float ry, Color centerCol, int edgeAlpha = 0) {
        using (var path = new GraphicsPath()) {
            path.AddEllipse(cx - rx, cy - ry, rx * 2, ry * 2);
            using (var pgb = new PathGradientBrush(path)) {
                pgb.CenterColor = centerCol;
                pgb.SurroundColors = new Color[] { Color.FromArgb(edgeAlpha, centerCol.R, centerCol.G, centerCol.B) };
                g.FillPath(pgb, path);
            }
        }
    }

    private static void DrawCrossHatch(Graphics g, RectangleF rect, int count, int seed, int alpha = 70) {
        var rng = new Random(seed);
        using (var pen = new Pen(Color.FromArgb(alpha, 8, 5, 12), 1.6f)) {
            for (int i = 0; i < count; i++) {
                float x = rect.X + (float)rng.NextDouble() * rect.Width;
                float y = rect.Y + (float)rng.NextDouble() * rect.Height;
                float len = 10f + (float)rng.NextDouble() * 18f;
                g.DrawLine(pen, x, y, x + len * 0.7f, y + len * 0.7f);
            }
        }
    }

    private static void DrawStarSpark(Graphics g, float cx, float cy, float r, Color col) {
        using (var path = new GraphicsPath()) {
            PointF[] pts = new PointF[8];
            for (int i = 0; i < 8; i++) {
                double a = i * Math.PI / 4.0;
                float rad = (i % 2 == 0) ? r : r * 0.25f;
                pts[i] = new PointF(cx + (float)Math.Cos(a) * rad, cy + (float)Math.Sin(a) * rad);
            }
            path.AddPolygon(pts);
            using (var br = new SolidBrush(col)) g.FillPath(br, path);
        }
    }

    // 为非透明像素叠加微妙的手绘水彩墨点纹理（避免生硬塑料感）
    private static void ApplyWatercolorGrain(Bitmap bmp, int seed) {
        int w = bmp.Width, h = bmp.Height;
        var rect = new Rectangle(0, 0, w, h);
        var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
        int len = Math.Abs(data.Stride) * h;
        byte[] buf = new byte[len];
        Marshal.Copy(data.Scan0, buf, 0, len);
        int stride = data.Stride;
        var rng = new Random(seed);

        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int p = y * stride + x * 4;
                byte a = buf[p + 3];
                if (a < 40) continue;
                int n = rng.Next(-13, 14);
                // 纸张暖暗颗粒微调
                int b = Math.Max(0, Math.Min(255, buf[p] + n));
                int g2 = Math.Max(0, Math.Min(255, buf[p + 1] + n));
                int r = Math.Max(0, Math.Min(255, buf[p + 2] + n));
                buf[p] = (byte)b; buf[p + 1] = (byte)g2; buf[p + 2] = (byte)r;
            }
        }
        Marshal.Copy(buf, 0, data.Scan0, len);
        bmp.UnlockBits(data);
    }

    private static void SaveAll(string name, int w, int h, int seed, Action<Graphics, int, int> drawFn, string d1, string d2, string d3) {
        using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
            using (var g = Graphics.FromImage(bmp)) {
                g.SmoothingMode = SmoothingMode.HighQuality;
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                g.Clear(Color.Transparent);
                drawFn(g, w, h);
            }
            ApplyWatercolorGrain(bmp, seed);
            bmp.Save(System.IO.Path.Combine(d1, name + ".png"), ImageFormat.Png);
            bmp.Save(System.IO.Path.Combine(d2, name + ".png"), ImageFormat.Png);
            bmp.Save(System.IO.Path.Combine(d3, name + ".png"), ImageFormat.Png);
        }
    }

    public static void PaintAll(string d1, string d2, string d3) {
        // 1. 暗影飞刃 weapon_shadow_dagger
        SaveAll("weapon_shadow_dagger", 384, 384, 101, (g, w, h) => {
            DrawGlow(g, 192, 192, 130, 130, Hex("#7c3aed", 75));
            Action<float> drawDagger = (ang) => {
                var st = g.Save();
                g.TranslateTransform(192, 192);
                g.RotateTransform(ang);
                // 刃身
                using (var blade = new GraphicsPath()) {
                    blade.AddPolygon(new PointF[] {
                        new PointF(0, -148), new PointF(26, -55), new PointF(16, 48),
                        new PointF(0, 62), new PointF(-16, 48), new PointF(-22, -45)
                    });
                    using (var lg = new LinearGradientBrush(new PointF(-26, -148), new PointF(26, 62), Hex("#cbd5e1"), Hex("#1e1b2e"))) {
                        g.FillPath(lg, blade);
                    }
                    // 中脊暗面
                    using (var half = new GraphicsPath()) {
                        half.AddPolygon(new PointF[] { new PointF(0, -148), new PointF(26, -55), new PointF(16, 48), new PointF(0, 62) });
                        using (var br = new SolidBrush(Hex("#0f0b1a", 135))) g.FillPath(br, half);
                    }
                    // 紫色月影符文
                    using (var rp = new Pen(Hex("#c084fc", 230), 3.5f)) {
                        g.DrawLine(rp, 0, -112, 0, 26);
                        g.DrawLine(rp, -7, -80, 7, -65);
                        g.DrawLine(rp, -7, -45, 7, -30);
                    }
                    using (var ink = Ink(6f)) g.DrawPath(ink, blade);
                }
                // 护手与手柄
                using (var guard = new GraphicsPath()) {
                    guard.AddPolygon(new PointF[] { new PointF(-36, 48), new PointF(36, 48), new PointF(24, 66), new PointF(-24, 66) });
                    using (var br = new SolidBrush(Hex("#524566"))) g.FillPath(br, guard);
                    using (var ink = Ink(5f)) g.DrawPath(ink, guard);
                }
                using (var grip = new SolidBrush(Hex("#2b1c24"))) g.FillRectangle(grip, -10, 64, 20, 66);
                using (var ink = Ink(5f)) g.DrawRectangle(ink, -10, 64, 20, 66);
                // 缠布斜纹
                using (var wp = new Pen(Hex("#7c2d3b"), 3f)) {
                    for (int y = 72; y <= 122; y += 12) g.DrawLine(wp, -9, y, 9, y + 6);
                }
                // 环首
                using (var p = new Pen(Hex("#a89bb8"), 7f)) g.DrawEllipse(p, -14, 128, 28, 28);
                using (var ink = Ink(4f)) g.DrawEllipse(ink, -17, 125, 34, 34);
                g.Restore(st);
            };
            drawDagger(-38f);
            drawDagger(38f);
            DrawStarSpark(g, 192, 192, 24, Hex("#e9d5ff", 210));
        }, d1, d2, d3);

        // 2. 秘法传送书柜 prop_bookshelf
        SaveAll("prop_bookshelf", 320, 384, 201, (g, w, h) => {
            DrawGlow(g, 160, 195, 135, 150, Hex("#9333ea", 90));
            // 哥特尖顶木柜外框
            using (var body = new GraphicsPath()) {
                body.AddPolygon(new PointF[] {
                    new PointF(34, 366), new PointF(34, 92), new PointF(160, 18),
                    new PointF(286, 92), new PointF(286, 366)
                });
                using (var lg = new LinearGradientBrush(new PointF(34, 18), new PointF(286, 366), Hex("#3d2838"), Hex("#1a101c"))) {
                    g.FillPath(lg, body);
                }
                using (var ink = Ink(7f)) g.DrawPath(ink, body);
            }
            // 内凹书格
            using (var br = new SolidBrush(Hex("#110a16"))) g.FillRectangle(br, 54, 94, 212, 252);
            // 4 层隔板与色彩斑驳的手绘古书
            string[] bookCols = { "#7f1d1d", "#1e3a5f", "#14532d", "#713f12", "#4c1d95", "#581c3a", "#3f3f46" };
            var rng = new Random(42);
            for (int row = 0; row < 4; row++) {
                int sy = 152 + row * 62;
                int bx = 60;
                while (bx < 248) {
                    int bw = rng.Next(15, 25);
                    int bh = rng.Next(42, 54);
                    if (bx + bw > 260) bw = 260 - bx;
                    string col = bookCols[rng.Next(bookCols.Length)];
                    using (var bb = new SolidBrush(Hex(col))) g.FillRectangle(bb, bx, sy - bh, bw - 2, bh);
                    using (var gp = new Pen(Hex("#d4af37", 190), 2f)) {
                        g.DrawLine(gp, bx + 2, sy - bh + 8, bx + bw - 4, sy - bh + 8);
                        g.DrawLine(gp, bx + 2, sy - 10, bx + bw - 4, sy - 10);
                    }
                    using (var ink = Ink(2.8f)) g.DrawRectangle(ink, bx, sy - bh, bw - 2, bh);
                    bx += bw;
                }
                // 木层板
                using (var sb = new SolidBrush(Hex("#4a3040"))) g.FillRectangle(sb, 48, sy, 224, 11);
                using (var ink = Ink(3.5f)) g.DrawRectangle(ink, 48, sy, 224, 11);
            }
            // 顶部鎏金雕花尖拱
            using (var gp = new Pen(Hex("#d4af37"), 4f)) {
                g.DrawLine(gp, 52, 92, 160, 32);
                g.DrawLine(gp, 268, 92, 160, 32);
            }
            // 中央秘法紫色传送旋涡符阵
            DrawGlow(g, 160, 212, 84, 84, Hex("#c084fc", 195));
            using (var rp = new Pen(Hex("#f3e8ff", 230), 3.5f)) {
                g.DrawEllipse(rp, 108, 160, 104, 104);
                g.DrawEllipse(rp, 126, 178, 68, 68);
                // 六芒星
                PointF[] t1 = { new PointF(160, 164), new PointF(202, 236), new PointF(118, 236) };
                PointF[] t2 = { new PointF(160, 260), new PointF(202, 188), new PointF(118, 188) };
                g.DrawPolygon(rp, t1); g.DrawPolygon(rp, t2);
            }
            DrawStarSpark(g, 160, 212, 26, Hex("#ffffff", 235));
        }, d1, d2, d3);

        // 3. 精灵月光泉 prop_moon_spring
        SaveAll("prop_moon_spring", 360, 320, 202, (g, w, h) => {
            DrawGlow(g, 180, 145, 155, 115, Hex("#34d399", 125));
            // 底座石柱
            using (var basePath = new GraphicsPath()) {
                basePath.AddPolygon(new PointF[] {
                    new PointF(78, 298), new PointF(96, 264), new PointF(132, 250), new PointF(138, 190),
                    new PointF(222, 190), new PointF(228, 250), new PointF(264, 264), new PointF(282, 298)
                });
                using (var lg = new LinearGradientBrush(new PointF(78, 190), new PointF(282, 298), Hex("#475569"), Hex("#1e293b"))) {
                    g.FillPath(lg, basePath);
                }
                DrawCrossHatch(g, new RectangleF(100, 210, 160, 80), 22, 17, 90);
                using (var ink = Ink(6f)) g.DrawPath(ink, basePath);
            }
            // 宽大石雕泉盆
            using (var bowl = new GraphicsPath()) {
                bowl.AddBezier(40, 148, 52, 222, 308, 222, 320, 148);
                bowl.CloseFigure();
                using (var lg = new LinearGradientBrush(new PointF(40, 148), new PointF(320, 222), Hex("#64748b"), Hex("#1e293b"))) {
                    g.FillPath(lg, bowl);
                }
                // 精灵藤蔓雕刻
                using (var vp = new Pen(Hex("#34d399", 200), 3.5f)) {
                    g.DrawArc(vp, 75, 158, 80, 42, 15, 150);
                    g.DrawArc(vp, 205, 158, 80, 42, 15, 150);
                }
                using (var ink = Ink(6f)) g.DrawPath(ink, bowl);
            }
            // 泉水面（荧光翡翠月光池）
            using (var water = new GraphicsPath()) {
                water.AddEllipse(44, 120, 272, 58);
                using (var lg = new LinearGradientBrush(new PointF(44, 120), new PointF(316, 178), Hex("#a7f3d0"), Hex("#059669"))) {
                    g.FillPath(lg, water);
                }
                using (var ink = Ink(5.5f)) g.DrawPath(ink, water);
            }
            // 中央喷涌水柱与月牙圣纹
            using (var spout = new GraphicsPath()) {
                spout.AddPolygon(new PointF[] {
                    new PointF(162, 146), new PointF(170, 62), new PointF(180, 46), new PointF(190, 62), new PointF(198, 146)
                });
                using (var br = new SolidBrush(Hex("#ecfdf5", 225))) g.FillPath(br, spout);
                using (var wp = new Pen(Hex("#34d399", 210), 4f)) {
                    g.DrawBezier(wp, 180, 56, 130, 70, 118, 125, 114, 148);
                    g.DrawBezier(wp, 180, 56, 230, 70, 242, 125, 246, 148);
                }
            }
            using (var rip = new Pen(Hex("#ffffff", 210), 3f)) {
                g.DrawEllipse(rip, 108, 134, 144, 28);
                g.DrawEllipse(rip, 138, 140, 84, 16);
            }
            DrawStarSpark(g, 180, 46, 22, Hex("#ffffff", 240));
            DrawStarSpark(g, 106, 94, 12, Hex("#6ee7b7", 230));
            DrawStarSpark(g, 256, 86, 14, Hex("#a7f3d0", 230));
        }, d1, d2, d3);

        // 4. 猩红血祭坛 prop_blood_altar
        SaveAll("prop_blood_altar", 360, 360, 203, (g, w, h) => {
            DrawGlow(g, 180, 155, 155, 145, Hex("#e11d48", 115));
            // 暗黑石砌祭坛台
            using (var baseR = new GraphicsPath()) {
                baseR.AddPolygon(new PointF[] {
                    new PointF(42, 336), new PointF(56, 304), new PointF(68, 202), new PointF(292, 202),
                    new PointF(304, 304), new PointF(318, 336)
                });
                using (var lg = new LinearGradientBrush(new PointF(42, 202), new PointF(318, 336), Hex("#3b2d42"), Hex("#140d18"))) {
                    g.FillPath(lg, baseR);
                }
                DrawCrossHatch(g, new RectangleF(70, 212, 220, 110), 28, 31, 95);
                using (var ink = Ink(6.5f)) g.DrawPath(ink, baseR);
            }
            // 祭坛桌面与破损猩红垂布
            using (var top = new SolidBrush(Hex("#4b3c54"))) g.FillRectangle(top, 38, 186, 284, 24);
            using (var ink = Ink(6f)) g.DrawRectangle(ink, 38, 186, 284, 24);
            using (var cloth = new GraphicsPath()) {
                cloth.AddPolygon(new PointF[] {
                    new PointF(112, 188), new PointF(248, 188), new PointF(242, 298),
                    new PointF(204, 282), new PointF(180, 318), new PointF(156, 284), new PointF(118, 300)
                });
                using (var lg = new LinearGradientBrush(new PointF(112, 188), new PointF(248, 318), Hex("#9f1239"), Hex("#4c0519"))) {
                    g.FillPath(lg, cloth);
                }
                using (var gp = new Pen(Hex("#d4af37"), 3.5f)) g.DrawPath(gp, cloth);
                using (var ink = Ink(5f)) g.DrawPath(ink, cloth);
            }
            // 左右双猩红蜡烛
            foreach (float cx in new float[] { 78f, 282f }) {
                using (var sb = new SolidBrush(Hex("#27272a"))) g.FillRectangle(sb, cx - 10, 168, 20, 20);
                using (var cb = new SolidBrush(Hex("#e7dec8"))) g.FillRectangle(cb, cx - 8, 118, 16, 52);
                using (var ink = Ink(4f)) g.DrawRectangle(ink, cx - 8, 118, 16, 52);
                using (var fl = new GraphicsPath()) {
                    fl.AddPolygon(new PointF[] { new PointF(cx, 78), new PointF(cx + 12, 108), new PointF(cx, 120), new PointF(cx - 12, 108) });
                    using (var fb = new SolidBrush(Hex("#ff3352"))) g.FillPath(fb, fl);
                    using (var ink = Ink(3f)) g.DrawPath(ink, fl);
                }
                using (var core = new SolidBrush(Hex("#fde047"))) g.FillEllipse(core, cx - 4, 100, 8, 14);
            }
            // 中央沸腾黄金血圣杯
            using (var cup = new GraphicsPath()) {
                cup.AddPolygon(new PointF[] {
                    new PointF(138, 112), new PointF(222, 112), new PointF(202, 152),
                    new PointF(188, 160), new PointF(188, 178), new PointF(212, 188),
                    new PointF(148, 188), new PointF(172, 178), new PointF(172, 160), new PointF(158, 152)
                });
                using (var lg = new LinearGradientBrush(new PointF(138, 112), new PointF(222, 188), Hex("#fde047"), Hex("#854d0e"))) {
                    g.FillPath(lg, cup);
                }
                using (var ink = Ink(5f)) g.DrawPath(ink, cup);
            }
            using (var bld = new SolidBrush(Hex("#ff1e42"))) g.FillEllipse(bld, 144, 102, 72, 22);
            using (var ink = Ink(4f)) g.DrawEllipse(ink, 144, 102, 72, 22);
            // 漂浮血祭符文环
            using (var rp = new Pen(Hex("#ff4d6d", 230), 3.5f)) {
                g.DrawEllipse(rp, 142, 34, 76, 52);
                g.DrawLine(rp, 180, 24, 180, 96);
            }
            DrawStarSpark(g, 180, 60, 20, Hex("#fecdd3", 235));
        }, d1, d2, d3);

        // 5. 归途星门 prop_star_gate
        SaveAll("prop_star_gate", 360, 384, 204, (g, w, h) => {
            DrawGlow(g, 180, 196, 168, 175, Hex("#10b981", 110));
            // 哥特石柱尖拱门框
            using (var arch = new GraphicsPath()) {
                arch.AddPolygon(new PointF[] {
                    new PointF(36, 366), new PointF(36, 140), new PointF(78, 66), new PointF(180, 16),
                    new PointF(282, 66), new PointF(324, 140), new PointF(324, 366),
                    new PointF(264, 366), new PointF(264, 154), new PointF(238, 104), new PointF(180, 68),
                    new PointF(122, 104), new PointF(96, 154), new PointF(96, 366)
                });
                using (var lg = new LinearGradientBrush(new PointF(36, 16), new PointF(324, 366), Hex("#4c4361"), Hex("#1a1626"))) {
                    g.FillPath(lg, arch);
                }
                DrawCrossHatch(g, new RectangleF(42, 80, 276, 270), 36, 55, 85);
                using (var ink = Ink(7f)) g.DrawPath(ink, arch);
            }
            // 内部深邃星空翡翠撤离漩涡
            using (var portal = new GraphicsPath()) {
                portal.AddPolygon(new PointF[] {
                    new PointF(98, 362), new PointF(98, 156), new PointF(124, 106), new PointF(180, 72),
                    new PointF(236, 106), new PointF(262, 156), new PointF(262, 362)
                });
                using (var lg = new LinearGradientBrush(new PointF(180, 72), new PointF(180, 362), Hex("#0f172a"), Hex("#064e3b"))) {
                    g.FillPath(lg, portal);
                }
                DrawGlow(g, 180, 215, 82, 125, Hex("#34d399", 210));
                DrawGlow(g, 180, 215, 42, 65, Hex("#ecfdf5", 230));
                using (var sp = new Pen(Hex("#a7f3d0", 210), 3.5f)) {
                    g.DrawEllipse(sp, 118, 134, 124, 162);
                    g.DrawEllipse(sp, 140, 162, 80, 106);
                }
                using (var ink = Ink(5f)) g.DrawPath(ink, portal);
            }
            // 拱门鎏金星象符文
            using (var gp = new Pen(Hex("#fde047", 235), 4f)) {
                g.DrawEllipse(gp, 166, 28, 28, 28);
                g.DrawLine(gp, 66, 170, 66, 326);
                g.DrawLine(gp, 294, 170, 294, 326);
                for (int y = 186; y <= 310; y += 30) {
                    g.DrawLine(gp, 56, y, 76, y + 10);
                    g.DrawLine(gp, 284, y + 10, 304, y);
                }
            }
            // 台阶
            using (var sb = new SolidBrush(Hex("#332d45"))) g.FillRectangle(sb, 24, 344, 312, 24);
            using (var ink = Ink(6f)) g.DrawRectangle(ink, 24, 344, 312, 24);
            DrawStarSpark(g, 180, 212, 30, Hex("#ffffff", 240));
        }, d1, d2, d3);

        // ===================== 10 件暗黑史诗【顶级大红圣物】 =====================

        // 6. 生命古树之心 red_tree_heart
        SaveAll("red_tree_heart", 384, 384, 301, (g, w, h) => {
            DrawGlow(g, 192, 192, 162, 162, Hex("#e11d48", 130));
            DrawGlow(g, 192, 192, 95, 95, Hex("#10b981", 110));
            // 盘根错节的古树心形外体
            using (var heart = new GraphicsPath()) {
                heart.AddBezier(192, 326, 70, 250, 56, 128, 128, 86);
                heart.AddBezier(128, 86, 164, 68, 184, 96, 192, 118);
                heart.AddBezier(192, 118, 200, 96, 220, 68, 256, 86);
                heart.AddBezier(256, 86, 328, 128, 314, 250, 192, 326);
                using (var lg = new LinearGradientBrush(new PointF(70, 80), new PointF(314, 326), Hex("#5c3a21"), Hex("#1f110c"))) {
                    g.FillPath(lg, heart);
                }
                using (var ink = Ink(7f)) g.DrawPath(ink, heart);
            }
            // 核心发光红宝石树心与翡翠灵脉
            using (var core = new GraphicsPath()) {
                core.AddPolygon(new PointF[] {
                    new PointF(192, 134), new PointF(242, 188), new PointF(192, 268), new PointF(142, 188)
                });
                using (var lg = new LinearGradientBrush(new PointF(142, 134), new PointF(242, 268), Hex("#ff6b81"), Hex("#9f1239"))) {
                    g.FillPath(lg, core);
                }
                using (var ink = Ink(5f)) g.DrawPath(ink, core);
            }
            using (var vp = new Pen(Hex("#34d399", 230), 4.5f)) {
                g.DrawBezier(vp, 120, 128, 148, 178, 152, 226, 192, 294);
                g.DrawBezier(vp, 264, 128, 236, 178, 232, 226, 192, 294);
            }
            using (var gp = new Pen(Hex("#fde047", 210), 3f)) {
                g.DrawBezier(gp, 192, 326, 155, 355, 110, 350, 88, 330);
                g.DrawBezier(gp, 192, 326, 229, 355, 274, 350, 296, 330);
            }
            DrawStarSpark(g, 192, 190, 28, Hex("#ffe4e6", 240));
        }, d1, d2, d3);

        // 7. 禁咒魔导书 red_forbidden_tome
        SaveAll("red_forbidden_tome", 384, 384, 302, (g, w, h) => {
            DrawGlow(g, 192, 192, 165, 165, Hex("#dc2626", 135));
            var st = g.Save();
            g.TranslateTransform(192, 192);
            g.RotateTransform(-12f);
            // 书页厚度与暗红厚重封皮
            using (var pages = new SolidBrush(Hex("#d6c7a1"))) g.FillRectangle(pages, -88, -126, 186, 256);
            using (var ink = Ink(6f)) g.DrawRectangle(ink, -88, -126, 186, 256);
            using (var cover = new GraphicsPath()) {
                cover.AddRectangle(new RectangleF(-102, -138, 192, 266));
                using (var lg = new LinearGradientBrush(new PointF(-102, -138), new PointF(90, 128), Hex("#881337"), Hex("#24050e"))) {
                    g.FillPath(lg, cover);
                }
                using (var ink = Ink(7f)) g.DrawPath(ink, cover);
            }
            // 四角黑金包边
            using (var gold = new SolidBrush(Hex("#d4af37"))) {
                g.FillPolygon(gold, new PointF[] { new PointF(-102, -138), new PointF(-52, -138), new PointF(-102, -88) });
                g.FillPolygon(gold, new PointF[] { new PointF(90, -138), new PointF(40, -138), new PointF(90, -88) });
                g.FillPolygon(gold, new PointF[] { new PointF(-102, 128), new PointF(-52, 128), new PointF(-102, 78) });
                g.FillPolygon(gold, new PointF[] { new PointF(90, 128), new PointF(40, 128), new PointF(90, 78) });
            }
            // 锁链交叉缠绕
            using (var cp = new Pen(Hex("#475569"), 11f)) {
                g.DrawLine(cp, -106, -65, 96, 65);
                g.DrawLine(cp, -106, 65, 96, -65);
            }
            using (var cp2 = new Pen(Hex("#0b0710"), 4f)) {
                g.DrawLine(cp2, -106, -65, 96, 65);
                g.DrawLine(cp2, -106, 65, 96, -65);
            }
            // 封面中央恶魔金红竖瞳
            using (var eye = new GraphicsPath()) {
                eye.AddBezier(-54, -4, -22, -46, 22, -46, 54, -4);
                eye.AddBezier(54, -4, 22, 38, -22, 38, -54, -4);
                using (var br = new SolidBrush(Hex("#fbbf24"))) g.FillPath(br, eye);
                using (var ir = new SolidBrush(Hex("#dc2626"))) g.FillEllipse(ir, -22, -26, 44, 44);
                using (var pu = new SolidBrush(Hex("#09040c"))) g.FillEllipse(pu, -6, -24, 12, 40);
                using (var ink = Ink(5.5f)) g.DrawPath(ink, eye);
            }
            g.Restore(st);
            DrawStarSpark(g, 192, 188, 22, Hex("#fde047", 230));
        }, d1, d2, d3);

        // 8. 贤者之石 red_philosopher_stone
        SaveAll("red_philosopher_stone", 384, 384, 303, (g, w, h) => {
            DrawGlow(g, 192, 192, 168, 168, Hex("#ef4444", 150));
            // 鎏金星象仪双环
            var st = g.Save();
            g.TranslateTransform(192, 192);
            using (var gp = new Pen(Hex("#f59e0b"), 10f)) {
                g.RotateTransform(28f);
                g.DrawEllipse(gp, -142, -62, 284, 124);
                using (var ink = Ink(3f)) g.DrawEllipse(ink, -147, -67, 294, 134);
                g.RotateTransform(-56f);
                g.DrawEllipse(gp, -142, -62, 284, 124);
                using (var ink = Ink(3f)) g.DrawEllipse(ink, -147, -67, 294, 134);
            }
            g.Restore(st);
            // 中央血红六边形炼金圣石
            using (var gem = new GraphicsPath()) {
                gem.AddPolygon(new PointF[] {
                    new PointF(192, 54), new PointF(274, 132), new PointF(256, 266),
                    new PointF(192, 330), new PointF(128, 266), new PointF(110, 132)
                });
                using (var lg = new LinearGradientBrush(new PointF(110, 54), new PointF(274, 330), Hex("#ff4d6d"), Hex("#7f1d1d"))) {
                    g.FillPath(lg, gem);
                }
                using (var ink = Ink(7f)) g.DrawPath(ink, gem);
            }
            // 晶面切棱高光
            using (var f1 = new SolidBrush(Hex("#fecdd3", 155))) {
                g.FillPolygon(f1, new PointF[] { new PointF(192, 54), new PointF(232, 152), new PointF(152, 152) });
            }
            using (var fp = new Pen(Hex("#fde047", 220), 3.5f)) {
                g.DrawPolygon(fp, new PointF[] { new PointF(192, 118), new PointF(236, 224), new PointF(148, 224) });
                g.DrawEllipse(fp, 168, 168, 48, 48);
            }
            DrawStarSpark(g, 192, 148, 30, Hex("#ffffff", 240));
        }, d1, d2, d3);

        // 9. 山之心·矮人王钻 red_dwarf_heart
        SaveAll("red_dwarf_heart", 384, 384, 304, (g, w, h) => {
            DrawGlow(g, 192, 192, 165, 165, Hex("#f97316", 135));
            DrawGlow(g, 192, 170, 120, 120, Hex("#ff2a4b", 125));
            // 巨型矮人王钻切割面
            using (var dia = new GraphicsPath()) {
                dia.AddPolygon(new PointF[] {
                    new PointF(118, 78), new PointF(266, 78), new PointF(324, 156),
                    new PointF(192, 326), new PointF(60, 156)
                });
                using (var lg = new LinearGradientBrush(new PointF(60, 78), new PointF(324, 326), Hex("#ff5975"), Hex("#9a3412"))) {
                    g.FillPath(lg, dia);
                }
                using (var hi = new SolidBrush(Hex("#fef08a", 150))) {
                    g.FillPolygon(hi, new PointF[] { new PointF(118, 78), new PointF(266, 78), new PointF(228, 156), new PointF(156, 156) });
                }
                using (var lp = new Pen(Hex("#fde047", 210), 3.5f)) {
                    g.DrawLine(lp, 60, 156, 324, 156);
                    g.DrawLine(lp, 118, 78, 156, 156); g.DrawLine(lp, 266, 78, 228, 156);
                    g.DrawLine(lp, 156, 156, 192, 326); g.DrawLine(lp, 228, 156, 192, 326);
                }
                using (var ink = Ink(7f)) g.DrawPath(ink, dia);
            }
            // 底部黑铁矮人符文爪托
            using (var claw = new GraphicsPath()) {
                claw.AddPolygon(new PointF[] {
                    new PointF(84, 210), new PointF(122, 266), new PointF(192, 344), new PointF(262, 266), new PointF(300, 210),
                    new PointF(270, 294), new PointF(192, 362), new PointF(114, 294)
                });
                using (var br = new SolidBrush(Hex("#334155"))) g.FillPath(br, claw);
                using (var ink = Ink(6f)) g.DrawPath(ink, claw);
            }
            DrawStarSpark(g, 192, 118, 34, Hex("#ffffff", 245));
        }, d1, d2, d3);

        // 10. 潮汐之泪·海皇珠 red_tide_tear
        SaveAll("red_tide_tear", 384, 384, 305, (g, w, h) => {
            DrawGlow(g, 192, 200, 165, 165, Hex("#06b6d4", 125));
            DrawGlow(g, 192, 196, 105, 105, Hex("#f43f5e", 130));
            // 暗银海皇三叉戟托架
            using (var tri = new GraphicsPath()) {
                tri.AddPolygon(new PointF[] {
                    new PointF(76, 112), new PointF(114, 188), new PointF(166, 298),
                    new PointF(192, 352), new PointF(218, 298), new PointF(270, 188), new PointF(308, 112),
                    new PointF(282, 226), new PointF(228, 316), new PointF(156, 316), new PointF(102, 226)
                });
                using (var lg = new LinearGradientBrush(new PointF(76, 112), new PointF(308, 352), Hex("#cbd5e1"), Hex("#334155"))) {
                    g.FillPath(lg, tri);
                }
                using (var ink = Ink(6f)) g.DrawPath(ink, tri);
            }
            // 水滴形猩红幽蓝海皇宝珠
            using (var drop = new GraphicsPath()) {
                drop.AddBezier(192, 52, 286, 168, 284, 282, 192, 298);
                drop.AddBezier(192, 298, 100, 282, 98, 168, 192, 52);
                using (var lg = new LinearGradientBrush(new PointF(120, 60), new PointF(264, 298), Hex("#ff4d6d"), Hex("#0e7490"))) {
                    g.FillPath(lg, drop);
                }
                using (var ink = Ink(7f)) g.DrawPath(ink, drop);
            }
            // 内部发光珍珠光斑
            using (var hi = new SolidBrush(Hex("#e0f2fe", 210))) g.FillEllipse(hi, 146, 148, 36, 56);
            DrawStarSpark(g, 192, 190, 26, Hex("#ffffff", 235));
        }, d1, d2, d3);

        // 11. 德古拉圣杯 red_dracula_grail
        SaveAll("red_dracula_grail", 384, 384, 306, (g, w, h) => {
            DrawGlow(g, 192, 160, 162, 162, Hex("#e11d48", 145));
            // 两侧暗黑蝙蝠翼装饰
            foreach (int s in new int[] { -1, 1 }) {
                using (var wing = new GraphicsPath()) {
                    wing.AddPolygon(new PointF[] {
                        new PointF(192 + s*56, 140), new PointF(192 + s*158, 74), new PointF(192 + s*142, 162),
                        new PointF(192 + s*112, 146), new PointF(192 + s*96, 194), new PointF(192 + s*52, 174)
                    });
                    using (var br = new SolidBrush(Hex("#2e1020"))) g.FillPath(br, wing);
                    using (var ink = Ink(6f)) g.DrawPath(ink, wing);
                }
            }
            // 哥特黄金圣杯身
            using (var cup = new GraphicsPath()) {
                cup.AddPolygon(new PointF[] {
                    new PointF(112, 82), new PointF(272, 82), new PointF(248, 186), new PointF(208, 212),
                    new PointF(208, 296), new PointF(264, 336), new PointF(120, 336),
                    new PointF(176, 296), new PointF(176, 212), new PointF(136, 186)
                });
                using (var lg = new LinearGradientBrush(new PointF(112, 82), new PointF(272, 336), Hex("#fde047"), Hex("#78350f"))) {
                    g.FillPath(lg, cup);
                }
                using (var ink = Ink(7f)) g.DrawPath(ink, cup);
            }
            // 沸腾鲜血与垂滴
            using (var bld = new GraphicsPath()) {
                bld.AddEllipse(118, 66, 148, 34);
                using (var br = new SolidBrush(Hex("#ff1e42"))) g.FillPath(br, bld);
                using (var ink = Ink(5f)) g.DrawPath(ink, bld);
            }
            using (var drip = new SolidBrush(Hex("#e11d48"))) {
                g.FillEllipse(drip, 146, 92, 16, 42);
                g.FillEllipse(drip, 224, 92, 14, 34);
            }
            // 杯身嵌红宝石
            using (var gem = new SolidBrush(Hex("#ff3352"))) g.FillEllipse(gem, 174, 134, 36, 46);
            using (var ink = Ink(4.5f)) g.DrawEllipse(ink, 174, 134, 36, 46);
            DrawStarSpark(g, 192, 80, 26, Hex("#fecdd3", 235));
        }, d1, d2, d3);

        // 12. 炽天使断翼 red_seraph_wing
        SaveAll("red_seraph_wing", 384, 384, 307, (g, w, h) => {
            DrawGlow(g, 192, 188, 168, 168, Hex("#f59e0b", 130));
            DrawGlow(g, 210, 175, 115, 115, Hex("#ff2a4b", 120));
            // 7 根层叠金红炽天使长羽
            float[,] feathers = {
                { 98, 290, 318, 68, 42 },
                { 106, 294, 326, 128, 38 },
                { 112, 298, 314, 184, 35 },
                { 116, 302, 286, 232, 32 },
                { 118, 304, 248, 274, 28 },
                { 104, 278, 250, 56, 36 },
                { 96, 268, 186, 72, 32 }
            };
            for (int i = 0; i < 7; i++) {
                float x1 = feathers[i, 0], y1 = feathers[i, 1], x2 = feathers[i, 2], y2 = feathers[i, 3], th = feathers[i, 4];
                float dx = x2 - x1, dy = y2 - y1;
                float len = (float)Math.Sqrt(dx * dx + dy * dy);
                float nx = -dy / len * th * 0.55f, ny = dx / len * th * 0.55f;
                using (var fp = new GraphicsPath()) {
                    fp.AddPolygon(new PointF[] {
                        new PointF(x1, y1),
                        new PointF(x1 + dx * 0.55f + nx, y1 + dy * 0.55f + ny),
                        new PointF(x2, y2),
                        new PointF(x1 + dx * 0.55f - nx, y1 + dy * 0.55f - ny)
                    });
                    using (var lg = new LinearGradientBrush(new PointF(x1, y1), new PointF(x2, y2), Hex("#fef3c7"), Hex("#e11d48"))) {
                        g.FillPath(lg, fp);
                    }
                    using (var ink = Ink(5.5f)) g.DrawPath(ink, fp);
                }
            }
            // 黄金断翼骨轴与光环
            using (var gp = new Pen(Hex("#fde047"), 11f)) g.DrawBezier(gp, 96, 316, 86, 198, 138, 108, 242, 58);
            using (var ink = Ink(4f)) g.DrawBezier(ink, 96, 316, 86, 198, 138, 108, 242, 58);
            using (var halo = new Pen(Hex("#fde047", 230), 5f)) g.DrawEllipse(halo, 78, 278, 72, 36);
            DrawStarSpark(g, 200, 148, 30, Hex("#ffffff", 240));
        }, d1, d2, d3);

        // 13. 深渊冥王冠 red_abyss_crown
        SaveAll("red_abyss_crown", 384, 384, 308, (g, w, h) => {
            DrawGlow(g, 192, 192, 166, 150, Hex("#9333ea", 130));
            DrawGlow(g, 192, 192, 115, 105, Hex("#e11d48", 125));
            // 五尖锯齿黑铁冥王冠
            using (var cr = new GraphicsPath()) {
                cr.AddPolygon(new PointF[] {
                    new PointF(68, 296), new PointF(50, 134), new PointF(112, 194), new PointF(134, 96),
                    new PointF(166, 182), new PointF(192, 58), new PointF(218, 182), new PointF(250, 96),
                    new PointF(272, 194), new PointF(334, 134), new PointF(316, 296)
                });
                using (var lg = new LinearGradientBrush(new PointF(50, 58), new PointF(334, 296), Hex("#475569"), Hex("#0f0a17"))) {
                    g.FillPath(lg, cr);
                }
                DrawCrossHatch(g, new RectangleF(76, 200, 230, 86), 22, 61, 100);
                using (var ink = Ink(7f)) g.DrawPath(ink, cr);
            }
            // 王冠鎏金底座与 3 枚猩红灵魂宝石
            using (var band = new SolidBrush(Hex("#78350f"))) g.FillRectangle(band, 70, 260, 244, 34);
            using (var ink = Ink(5.5f)) g.DrawRectangle(ink, 70, 260, 244, 34);
            foreach (float gx in new float[] { 118f, 192f, 266f }) {
                float r = (gx == 192f) ? 24f : 16f;
                using (var gb = new SolidBrush(Hex("#ff2a4b"))) g.FillEllipse(gb, gx - r, 232 - r, r * 2, r * 2.2f);
                using (var ink = Ink(4.5f)) g.DrawEllipse(ink, gx - r, 232 - r, r * 2, r * 2.2f);
            }
            DrawStarSpark(g, 192, 62, 26, Hex("#ff4d6d", 240));
            DrawStarSpark(g, 192, 230, 20, Hex("#fecdd3", 240));
        }, d1, d2, d3);

        // 14. 远古龙蛋 red_dragon_egg
        SaveAll("red_dragon_egg", 384, 384, 309, (g, w, h) => {
            DrawGlow(g, 192, 198, 165, 168, Hex("#ea580c", 140));
            DrawGlow(g, 192, 198, 120, 125, Hex("#e11d48", 130));
            // 巨型黑曜石龙蛋轮廓
            using (var egg = new GraphicsPath()) {
                egg.AddBezier(192, 46, 294, 58, 314, 214, 282, 296);
                egg.AddBezier(282, 296, 256, 348, 128, 348, 102, 296);
                egg.AddBezier(102, 296, 70, 214, 90, 58, 192, 46);
                using (var lg = new LinearGradientBrush(new PointF(90, 46), new PointF(294, 348), Hex("#3f2e3e"), Hex("#14090d"))) {
                    g.FillPath(lg, egg);
                }
                // 层叠黑龙鳞片
                var st = g.Save();
                g.SetClip(egg);
                using (var sp = new Pen(Hex("#7f1d1d", 210), 4f)) {
                    for (int row = 0; row < 8; row++) {
                        int y = 74 + row * 36;
                        int off = (row % 2) * 22;
                        for (int x = 68 + off; x < 316; x += 44) {
                            g.DrawArc(sp, x - 20, y - 16, 40, 32, 10, 160);
                        }
                    }
                }
                // 滚烫熔岩裂纹（发光红金！）
                using (var mp = new Pen(Hex("#ff3352"), 8f)) {
                    g.DrawLines(mp, new PointF[] { new PointF(146, 118), new PointF(182, 166), new PointF(158, 218), new PointF(214, 266), new PointF(192, 314) });
                    g.DrawLines(mp, new PointF[] { new PointF(248, 132), new PointF(216, 186), new PointF(244, 232) });
                }
                using (var mp2 = new Pen(Hex("#fde047"), 3.5f)) {
                    g.DrawLines(mp2, new PointF[] { new PointF(146, 118), new PointF(182, 166), new PointF(158, 218), new PointF(214, 266), new PointF(192, 314) });
                    g.DrawLines(mp2, new PointF[] { new PointF(248, 132), new PointF(216, 186), new PointF(244, 232) });
                }
                g.Restore(st);
                using (var ink = Ink(7.5f)) g.DrawPath(ink, egg);
            }
            DrawStarSpark(g, 182, 168, 28, Hex("#fef08a", 240));
        }, d1, d2, d3);

        // 15. 创世原初魔核 red_genesis_core
        SaveAll("red_genesis_core", 384, 384, 310, (g, w, h) => {
            DrawGlow(g, 192, 192, 174, 174, Hex("#d946ef", 130));
            DrawGlow(g, 192, 192, 130, 130, Hex("#ff2a4b", 145));
            // 三层交错旧神黑金星环
            foreach (float ang in new float[] { -30f, 30f, 90f }) {
                var st = g.Save();
                g.TranslateTransform(192, 192);
                g.RotateTransform(ang);
                using (var gp = new Pen(Hex("#d4af37"), 9f)) g.DrawEllipse(gp, -152, -56, 304, 112);
                using (var ink = Ink(3.5f)) g.DrawEllipse(ink, -156, -60, 312, 120);
                g.Restore(st);
            }
            // 中央原初宇宙星云核心球
            using (var orb = new GraphicsPath()) {
                orb.AddEllipse(112, 112, 160, 160);
                using (var pgb = new PathGradientBrush(orb)) {
                    pgb.CenterColor = Hex("#fef08a");
                    pgb.SurroundColors = new Color[] { Hex("#4c0519") };
                    g.FillPath(pgb, orb);
                }
                using (var sw = new Pen(Hex("#ff4d6d", 220), 5f)) {
                    g.DrawArc(sw, 126, 126, 132, 132, 0, 240);
                    g.DrawArc(sw, 146, 146, 92, 92, 120, 240);
                }
                using (var ink = Ink(7f)) g.DrawPath(ink, orb);
            }
            DrawStarSpark(g, 192, 192, 36, Hex("#ffffff", 245));
            DrawStarSpark(g, 82, 108, 16, Hex("#fde047", 230));
            DrawStarSpark(g, 304, 276, 16, Hex("#f472b6", 230));
        }, d1, d2, d3);
    }
}
"@

Add-Type -TypeDefinition $csCode -ReferencedAssemblies System.Drawing
[GothicSpritePainter]::PaintAll($OutPreview, $OutCocosTex, $OutCocosRes)
Write-Output "PAINTED ALL 15 DARK-GOTHIC SPRITES SUCCESSFULLY"
