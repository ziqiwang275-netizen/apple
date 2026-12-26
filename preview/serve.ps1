$port = 8899
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$port/")
$listener.Prefixes.Add("http://localhost:$port/")
$listener.Start()
Write-Output "Preview server running at http://localhost:$port/"

try {
    while ($listener.IsListening) {
        $ctx = $listener.GetContext()
        try {
            $reqPath = $ctx.Request.Url.AbsolutePath.TrimStart('/')
            if ([string]::IsNullOrEmpty($reqPath)) { $reqPath = "index.html" }
            $fullPath = Join-Path $root $reqPath
            if (Test-Path $fullPath -PathType Leaf) {
                $bytes = [System.IO.File]::ReadAllBytes($fullPath)
                $ext = [System.IO.Path]::GetExtension($fullPath).ToLower()
                switch ($ext) {
                    ".html" { $ctx.Response.ContentType = "text/html; charset=utf-8" }
                    ".js"   { $ctx.Response.ContentType = "application/javascript; charset=utf-8" }
                    ".css"  { $ctx.Response.ContentType = "text/css; charset=utf-8" }
                    ".jpg"  { $ctx.Response.ContentType = "image/jpeg" }
                    ".jpeg" { $ctx.Response.ContentType = "image/jpeg" }
                    ".png"  { $ctx.Response.ContentType = "image/png" }
                    default { $ctx.Response.ContentType = "application/octet-stream" }
                }
                $ctx.Response.ContentLength64 = $bytes.Length
                $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
            } else {
                $ctx.Response.StatusCode = 404
            }
        } catch {
            # Ignore abrupt client disconnect mid-transfer
        } finally {
            try { $ctx.Response.OutputStream.Close() } catch {}
        }
    }
} finally {
    $listener.Stop()
}
