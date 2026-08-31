$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

$workspaceRoot = Split-Path -Parent $PSScriptRoot
$sourcePath = Join-Path $workspaceRoot 'apps\mobile\assets\images\helpdesk-icon.png'
$outputDirectory = Join-Path $workspaceRoot 'apps\mobile\store-assets'
$appStorePath = Join-Path $outputDirectory 'helpdesk-app-store-1024.png'
$playStorePath = Join-Path $outputDirectory 'helpdesk-google-play-512.png'
$brandBackground = [System.Drawing.Color]::FromArgb(255, 8, 10, 11)

New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null

function Export-StoreIcon {
  param(
    [Parameter(Mandatory)] [System.Drawing.Image] $Source,
    [Parameter(Mandatory)] [int] $Size,
    [Parameter(Mandatory)] [string] $Destination,
    [Parameter(Mandatory)] [System.Drawing.Imaging.PixelFormat] $PixelFormat
  )

  $bitmap = [System.Drawing.Bitmap]::new($Size, $Size, $PixelFormat)
  $bitmap.SetResolution(72, 72)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  try {
    $graphics.Clear($brandBackground)
    $graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceOver
    $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.DrawImage($Source, [System.Drawing.Rectangle]::new(0, 0, $Size, $Size))
    $bitmap.Save($Destination, [System.Drawing.Imaging.ImageFormat]::Png)
  }
  finally {
    $graphics.Dispose()
    $bitmap.Dispose()
  }
}

$source = [System.Drawing.Image]::FromFile($sourcePath)
try {
  if ($source.Width -ne 1024 -or $source.Height -ne 1024) {
    throw "A fonte precisa ter 1024x1024, mas possui $($source.Width)x$($source.Height)."
  }

  Export-StoreIcon -Source $source -Size 1024 -Destination $appStorePath `
    -PixelFormat ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  Export-StoreIcon -Source $source -Size 512 -Destination $playStorePath `
    -PixelFormat ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
}
finally {
  $source.Dispose()
}

$appStoreImage = [System.Drawing.Image]::FromFile($appStorePath)
$playStoreImage = [System.Drawing.Image]::FromFile($playStorePath)
try {
  if ($appStoreImage.Width -ne 1024 -or $appStoreImage.Height -ne 1024) {
    throw 'O icone da App Store nao foi gerado em 1024x1024.'
  }
  if ($appStoreImage.PixelFormat.ToString() -match 'Argb') {
    throw 'O icone da App Store ainda contem canal alfa.'
  }
  if ($playStoreImage.Width -ne 512 -or $playStoreImage.Height -ne 512) {
    throw 'O icone da Google Play nao foi gerado em 512x512.'
  }
  if ((Get-Item -LiteralPath $playStorePath).Length -gt 1MB) {
    throw 'O icone da Google Play excede 1 MB.'
  }

  @(
    [pscustomobject]@{
      Loja = 'App Store'
      Arquivo = $appStorePath
      Dimensoes = '1024x1024'
      PixelFormat = $appStoreImage.PixelFormat.ToString()
      Bytes = (Get-Item -LiteralPath $appStorePath).Length
    },
    [pscustomobject]@{
      Loja = 'Google Play'
      Arquivo = $playStorePath
      Dimensoes = '512x512'
      PixelFormat = $playStoreImage.PixelFormat.ToString()
      Bytes = (Get-Item -LiteralPath $playStorePath).Length
    }
  ) | ConvertTo-Json -Compress
}
finally {
  $appStoreImage.Dispose()
  $playStoreImage.Dispose()
}
