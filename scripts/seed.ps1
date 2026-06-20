# PowerShell RAG seeder — reads keys from .env, no hardcoded secrets
$ErrorActionPreference = "Stop"

$envFile = Join-Path $PSScriptRoot ".." ".env"
if (-not (Test-Path $envFile)) { Write-Host "ERROR: .env not found"; exit 1 }

Get-Content $envFile | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#")) {
        $idx = $line.IndexOf("=")
        if ($idx -gt 0) {
            $key = $line.Substring(0, $idx).Trim()
            $val = $line.Substring($idx + 1).Trim().Trim('"').Trim("'")
            Set-Variable -Name $key -Value $val -Scope Script
        }
    }
}

$UPSTASH_URL = $UPSTASH_VECTOR_REST_URL
$UPSTASH_TOKEN = $UPSTASH_VECTOR_REST_TOKEN
$EMBED_KEY = $EMBEDDING_API_KEY
$EMBED_URL = $EMBEDDING_BASE_URL
$EMBED_MODEL = if ($EMBEDDING_MODEL) { $EMBEDDING_MODEL } else { "text-embedding-3-small" }
$VECTOR_DIM = if ($VECTOR_DIM) { [int]$VECTOR_DIM } else { 1536 }

if (-not $UPSTASH_URL -or -not $UPSTASH_TOKEN) { Write-Host "ERROR: UPSTASH_VECTOR_REST_URL/TOKEN not in .env"; exit 1 }
if (-not $EMBED_KEY -or -not $EMBED_URL) { Write-Host "ERROR: EMBEDDING_API_KEY/BASE_URL not in .env"; exit 1 }

$kbDir = Join-Path $PSScriptRoot ".." "knowledge_base"
$files = Get-ChildItem $kbDir -Filter "*.md"
Write-Host "Seeding $($files.Count) files into Upstash..."

foreach ($file in $files) {
    $text = (Get-Content $file.FullName -Raw -Encoding UTF8).Trim()
    $embedBody = @{ model = $EMBED_MODEL; input = $text } | ConvertTo-Json -Compress
    try {
        $embedResp = Invoke-RestMethod -Uri "$EMBED_URL/embeddings" -Method POST -Headers @{"Authorization"="Bearer $EMBED_KEY";"Content-Type"="application/json"} -Body $embedBody
        $fullVec = [double[]]$embedResp.data[0].embedding
        $vec = $fullVec[0..($VECTOR_DIM - 1)]
        Write-Host "  Embedded $($file.Name) -> dim=$($vec.Count)"
    } catch {
        Write-Host "  EMBED FAILED $($file.Name): $($_.Exception.Message)"; continue
    }

    $snippet = $text.Substring(0, [Math]::Min(800, $text.Length))
    $upsertPayload = '[{"id":"' + $file.Name + '","vector":[' + ($vec -join ',') + '],"metadata":{"source_file":"' + $file.Name + '","content":' + ($snippet | ConvertTo-Json) + '}}]'
    try {
        $r = Invoke-WebRequest -Uri "$UPSTASH_URL/upsert" -Method POST -Headers @{"Authorization"="Bearer $UPSTASH_TOKEN";"Content-Type"="application/json"} -Body $upsertPayload -UseBasicParsing
        Write-Host "  Upserted: $($r.StatusCode) $($r.Content)"
    } catch {
        Write-Host "  UPSERT FAILED $($file.Name): $($_.Exception.Message)"
    }
}

Write-Host "Done! Verifying count..."
$info = Invoke-RestMethod -Uri "$UPSTASH_URL/info" -Headers @{"Authorization"="Bearer $UPSTASH_TOKEN"}
Write-Host "Vector count: $($info.result.vectorCount)"
