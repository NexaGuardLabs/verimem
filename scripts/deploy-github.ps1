param(
  [Parameter(Mandatory=$true)]
  [string]$RepoUrl,
  [string]$Version = "v1.0.0"
)

$ErrorActionPreference = "Stop"

Write-Host "1/5 Running strict typecheck and test suite..." -ForegroundColor Cyan
npm run verify
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "2/5 Initializing Git repository..." -ForegroundColor Cyan
if (-not (Test-Path ".git")) {
  git init
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
git add .
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$status = git status --porcelain
if ($status) {
  git commit -m "chore(release): publish VeriMem $Version"
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "3/5 Pushing main branch to GitHub..." -ForegroundColor Cyan
git branch -M main
$existingRemote = git remote
if ($existingRemote -contains "origin") {
  git remote set-url origin $RepoUrl
} else {
  git remote add origin $RepoUrl
}
git push -u origin main
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "4/5 Creating and pushing release tag $Version..." -ForegroundColor Cyan
git tag -f $Version
git push -f origin $Version
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "5/5 Publishing GitHub Release (if gh CLI is installed)..." -ForegroundColor Cyan
if (Get-Command gh -ErrorAction SilentlyContinue) {
  gh release create $Version --title "VeriMem $Version — Initial Public Release" --notes-file "RELEASE_NOTES_v1.0.0.md"
  Write-Host "GitHub Release $Version published!" -ForegroundColor Green
} else {
  Write-Host "GitHub CLI (gh) not found. Create release manually on GitHub using RELEASE_NOTES_v1.0.0.md." -ForegroundColor Yellow
}
