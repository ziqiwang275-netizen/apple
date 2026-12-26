param(
    [string]$OutPreview = "d:\work\apple\preview\sprites",
    [string]$OutCocosTex = "d:\work\apple\abyss-extraction\assets\textures\sprites",
    [string]$OutCocosRes = "d:\work\apple\abyss-extraction\assets\resources\sprites",
    [int]$MaxSize = 384
)

$Files = @(
    @{ Key = "hero_hunter";         Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\relic_hunter_sprite_1797590080722.jpg"; CleanInner = $false },
    @{ Key = "enemy_imp";           Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\abyssal_goblin_imp_sprite_1797590084652.jpg"; CleanInner = $false },
    @{ Key = "enemy_gargoyle";      Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\cursed_stone_gargoyle_knight_1797590082287.jpg"; CleanInner = $false },
    @{ Key = "enemy_hunter";        Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\crimson_fallen_hunter_sprite_1797590088692.jpg"; CleanInner = $false },
    @{ Key = "enemy_boss";          Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\obsidian_dragon_sovereign_boss_1797590084780.jpg"; CleanInner = $false },
    @{ Key = "weapon_dragon_sword"; Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\dark_gothic_dragonflame_greatsword_1797590097357.jpg"; CleanInner = $false },
    @{ Key = "weapon_arcane_staff"; Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\dark_gothic_arcane_staff_1797590095764.jpg"; CleanInner = $false },
    @{ Key = "weapon_elf_bow";      Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\dark_elven_moonbow_sprite_1797590095901.jpg"; CleanInner = $true },
    @{ Key = "weapon_crimson_whip"; Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\crimson_demon_whip_sprite_1797590139959.jpg"; CleanInner = $false },
    @{ Key = "weapon_necro_tome";   Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\necromancer_grimoire_icon_1797594228216.jpg"; CleanInner = $false },
    @{ Key = "weapon_holy_shield";  Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\templar_judgment_shield_1797594225759.jpg"; CleanInner = $false },
    @{ Key = "weapon_thunder_flask";Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\alchemical_thunder_flask_icon_1797594226590.jpg"; CleanInner = $false },
    @{ Key = "prop_chest";          Src = "C:\Users\22326\.gemini\antigravity\brain\ba4d4911-0b48-45a5-ae3f-0f41a36d5992\gothic_treasure_chest_sprite_1797594227639.jpg"; CleanInner = $false }
)

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Path $OutPreview -Force | Out-Null
New-Item -ItemType Directory -Path $OutCocosTex -Force | Out-Null
New-Item -ItemType Directory -Path $OutCocosRes -Force | Out-Null

$csCode = @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class SpriteCutoutV2 {
    public static void Process(string srcPath, string dst1, string dst2, string dst3, int maxSize, bool cleanInnerWhite) {
        using (var raw = new Bitmap(srcPath)) {
            int w = raw.Width, h = raw.Height;
            using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
                using (var g = Graphics.FromImage(bmp)) {
                    g.DrawImage(raw, 0, 0, w, h);
                }
                var rect = new Rectangle(0, 0, w, h);
                var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
                int len = Math.Abs(data.Stride) * h;
                byte[] buf = new byte[len];
                Marshal.Copy(data.Scan0, buf, 0, len);
                int stride = data.Stride;

                bool[] visited = new bool[w * h];
                bool[] isBg = new bool[w * h];
                var q = new Queue<int>();

                Action<int, int> trySeed = (sx, sy) => {
                    int idx = sy * w + sx;
                    if (visited[idx]) return;
                    int p = sy * stride + sx * 4;
                    int b = buf[p], g2 = buf[p + 1], r = buf[p + 2];
                    if (r > 230 && g2 > 230 && b > 230) {
                        visited[idx] = true;
                        q.Enqueue(idx);
                    }
                };

                for (int x = 0; x < w; x++) { trySeed(x, 0); trySeed(x, h - 1); }
                for (int y = 0; y < h; y++) { trySeed(0, y); trySeed(w - 1, y); }

                int[] dx = { 1, -1, 0, 0 };
                int[] dy = { 0, 0, 1, -1 };

                while (q.Count > 0) {
                    int cur = q.Dequeue();
                    isBg[cur] = true;
                    int cx = cur % w, cy = cur / w;
                    for (int k = 0; k < 4; k++) {
                        int nx = cx + dx[k], ny = cy + dy[k];
                        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                        int nidx = ny * w + nx;
                        if (visited[nidx]) continue;
                        int p = ny * stride + nx * 4;
                        int b = buf[p], g2 = buf[p + 1], r = buf[p + 2];
                        int maxC = Math.Max(r, Math.Max(g2, b));
                        int minC = Math.Min(r, Math.Min(g2, b));
                        if (minC > 222 && (maxC - minC) < 28) {
                            visited[nidx] = true;
                            q.Enqueue(nidx);
                        }
                    }
                }

                // 若启用内部封闭白区抠除（如精灵古弓弓弦内侧的纯白底区），对面积 > 200px 的近白低饱和连通块去背
                if (cleanInnerWhite) {
                    bool[] innerVis = new bool[w * h];
                    for (int y = 1; y < h - 1; y++) {
                        for (int x = 1; x < w - 1; x++) {
                            int idx = y * w + x;
                            if (isBg[idx] || innerVis[idx]) continue;
                            int p = y * stride + x * 4;
                            int b = buf[p], g2 = buf[p + 1], r = buf[p + 2];
                            int maxC = Math.Max(r, Math.Max(g2, b));
                            int minC = Math.Min(r, Math.Min(g2, b));
                            if (minC > 236 && (maxC - minC) < 18) {
                                var comp = new List<int>();
                                var iq = new Queue<int>();
                                innerVis[idx] = true;
                                iq.Enqueue(idx);
                                while (iq.Count > 0) {
                                    int cur = iq.Dequeue();
                                    comp.Add(cur);
                                    int cx = cur % w, cy = cur / w;
                                    for (int k = 0; k < 4; k++) {
                                        int nx = cx + dx[k], ny = cy + dy[k];
                                        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                                        int nidx = ny * w + nx;
                                        if (isBg[nidx] || innerVis[nidx]) continue;
                                        int np = ny * stride + nx * 4;
                                        int nb = buf[np], ng = buf[np + 1], nr = buf[np + 2];
                                        int nMax = Math.Max(nr, Math.Max(ng, nb));
                                        int nMin = Math.Min(nr, Math.Min(ng, nb));
                                        if (nMin > 224 && (nMax - nMin) < 26) {
                                            innerVis[nidx] = true;
                                            iq.Enqueue(nidx);
                                        }
                                    }
                                }
                                if (comp.Count > 180) {
                                    foreach (int cidx in comp) isBg[cidx] = true;
                                }
                            }
                        }
                    }
                }

                // 清理背景 + 1px 抗白边柔和过渡
                int minX = w, minY = h, maxX = 0, maxY = 0;
                for (int y = 0; y < h; y++) {
                    for (int x = 0; x < w; x++) {
                        int idx = y * w + x;
                        int p = y * stride + x * 4;
                        if (isBg[idx]) {
                            buf[p + 3] = 0;
                        } else {
                            bool adjBg = false;
                            if (x > 0 && isBg[idx - 1]) adjBg = true;
                            else if (x < w - 1 && isBg[idx + 1]) adjBg = true;
                            else if (y > 0 && isBg[idx - w]) adjBg = true;
                            else if (y < h - 1 && isBg[idx + w]) adjBg = true;

                            int b = buf[p], g2 = buf[p + 1], r = buf[p + 2];
                            int lum = (r + g2 + b) / 3;
                            if (adjBg && lum > 190) {
                                int a = Math.Max(0, Math.Min(255, (242 - lum) * 5));
                                buf[p + 3] = (byte)a;
                            }
                            if (buf[p + 3] > 20) {
                                if (x < minX) minX = x;
                                if (x > maxX) maxX = x;
                                if (y < minY) minY = y;
                                if (y > maxY) maxY = y;
                            }
                        }
                    }
                }
                Marshal.Copy(buf, 0, data.Scan0, len);
                bmp.UnlockBits(data);

                if (maxX <= minX || maxY <= minY) { minX = 0; minY = 0; maxX = w - 1; maxY = h - 1; }
                int pad = 6;
                minX = Math.Max(0, minX - pad);
                minY = Math.Max(0, minY - pad);
                maxX = Math.Min(w - 1, maxX + pad);
                maxY = Math.Min(h - 1, maxY + pad);
                int cw = maxX - minX + 1, ch = maxY - minY + 1;

                double scale = Math.Min(1.0, (double)maxSize / Math.Max(cw, ch));
                int tw = Math.Max(1, (int)Math.Round(cw * scale));
                int th = Math.Max(1, (int)Math.Round(ch * scale));

                using (var outBmp = new Bitmap(tw, th, PixelFormat.Format32bppArgb)) {
                    using (var g = Graphics.FromImage(outBmp)) {
                        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                        g.SmoothingMode = SmoothingMode.HighQuality;
                        g.Clear(Color.Transparent);
                        g.DrawImage(bmp, new Rectangle(0, 0, tw, th), new Rectangle(minX, minY, cw, ch), GraphicsUnit.Pixel);
                    }
                    outBmp.Save(dst1, ImageFormat.Png);
                    outBmp.Save(dst2, ImageFormat.Png);
                    outBmp.Save(dst3, ImageFormat.Png);
                }
            }
        }
    }
}
"@

Add-Type -TypeDefinition $csCode -ReferencedAssemblies System.Drawing

foreach ($item in $Files) {
    $key = $item.Key
    $src = $item.Src
    $d1 = Join-Path $OutPreview ($key + ".png")
    $d2 = Join-Path $OutCocosTex ($key + ".png")
    $d3 = Join-Path $OutCocosRes ($key + ".png")
    [SpriteCutoutV2]::Process($src, $d1, $d2, $d3, $MaxSize, $item.CleanInner)
    Write-Output ("CUTOUT OK: " + $key + ".png (CleanInner=" + $item.CleanInner + ")")
}
