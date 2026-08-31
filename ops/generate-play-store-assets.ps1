param(
    [string]$SourceDirectory = (Join-Path $PSScriptRoot '..\apps\mobile\store-assets\play-listing\raw'),
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '..\apps\mobile\store-assets\play-listing')
)

Add-Type -AssemblyName System.Drawing

$resolvedOutput = [System.IO.Path]::GetFullPath($OutputDirectory)
[System.IO.Directory]::CreateDirectory($resolvedOutput) | Out-Null

function Save-OpaquePng {
    param(
        [Parameter(Mandatory = $true)][string]$InputPath,
        [Parameter(Mandatory = $true)][string]$OutputPath
    )

    $source = [System.Drawing.Image]::FromFile($InputPath)
    try {
        $bitmap = New-Object System.Drawing.Bitmap($source.Width, $source.Height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
        try {
            $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
            try {
                $graphics.Clear([System.Drawing.Color]::FromArgb(8, 10, 11))
                $graphics.DrawImage($source, 0, 0, $source.Width, $source.Height)
            }
            finally {
                $graphics.Dispose()
            }
            $bitmap.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)
        }
        finally {
            $bitmap.Dispose()
        }
    }
    finally {
        $source.Dispose()
    }
}

function New-FeatureGraphic {
    param(
        [Parameter(Mandatory = $true)][string]$OutputPath,
        [Parameter(Mandatory = $true)][string]$LogoPath
    )

    $width = 1024
    $height = 500
    $bitmap = New-Object System.Drawing.Bitmap($width, $height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    try {
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
            $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

            $background = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
                (New-Object System.Drawing.Rectangle(0, 0, $width, $height)),
                [System.Drawing.Color]::FromArgb(6, 9, 12),
                [System.Drawing.Color]::FromArgb(10, 30, 35),
                18
            )
            $graphics.FillRectangle($background, 0, 0, $width, $height)
            $background.Dispose()

            $glowGreen = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(35, 0, 213, 134))
            $glowBlue = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(30, 0, 143, 206))
            $graphics.FillEllipse($glowGreen, 700, -170, 460, 460)
            $graphics.FillEllipse($glowBlue, 770, 250, 360, 360)
            $glowGreen.Dispose()
            $glowBlue.Dispose()

            $linePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(105, 0, 213, 134), 4)
            $graphics.DrawLine($linePen, 80, 153, 202, 153)
            $linePen.Dispose()

            $titleFont = New-Object System.Drawing.Font('Segoe UI', 58, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
            $subtitleFont = New-Object System.Drawing.Font('Segoe UI', 27, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
            $tagFont = New-Object System.Drawing.Font('Segoe UI', 20, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
            $white = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(245, 248, 250))
            $muted = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(185, 204, 211))
            $green = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(0, 213, 134))

            $graphics.DrawString('N3', $tagFont, $green, 80, 105)
            $graphics.DrawString('N3 Helpdesk', $titleFont, $white, 76, 174)
            $tagline = 'Sua central de atendimentos, onde voc' + [char]0x00EA + ' estiver.'
            $graphics.DrawString($tagline, $subtitleFont, $muted, 82, 274)

            $titleFont.Dispose()
            $subtitleFont.Dispose()
            $tagFont.Dispose()
            $white.Dispose()
            $muted.Dispose()
            $green.Dispose()

            $logo = [System.Drawing.Image]::FromFile($LogoPath)
            try {
                $graphics.DrawImage($logo, 735, 115, 230, 230)
            }
            finally {
                $logo.Dispose()
            }
        }
        finally {
            $graphics.Dispose()
        }
        $bitmap.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    }
    finally {
        $bitmap.Dispose()
    }
}

$logoPath = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\apps\mobile\assets\images\helpdesk-icon-foreground.png'))
New-FeatureGraphic -OutputPath (Join-Path $resolvedOutput 'feature-graphic-1024x500.png') -LogoPath $logoPath

$screenshots = @(
    @{ Raw = 'phone-01-login-portrait-1080x1920.png'; Output = 'phone-01-login-portrait-1080x1920.png' },
    @{ Raw = 'phone-02-login-validation-1080x1920.png'; Output = 'phone-02-login-validation-1080x1920.png' },
    @{ Raw = 'tablet-7-01-login-portrait-1200x1920.png'; Output = 'tablet-7-01-login-portrait-1200x1920.png' },
    @{ Raw = 'tablet-10-01-login-landscape-1920x1200.png'; Output = 'tablet-10-01-login-landscape-1920x1200.png' },
    @{ Raw = 'chromebook-01-login-1920x1080.png'; Output = 'chromebook-01-login-1920x1080.png' }
)

foreach ($screenshot in $screenshots) {
    $inputPath = Join-Path $SourceDirectory $screenshot.Raw
    if (Test-Path -LiteralPath $inputPath) {
        Save-OpaquePng -InputPath $inputPath -OutputPath (Join-Path $resolvedOutput $screenshot.Output)
    }
}

Write-Output "Play Store assets generated in $resolvedOutput"
