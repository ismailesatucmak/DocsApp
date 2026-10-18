# Regenerates legacy/OpenDocument samples with the locally installed Microsoft Office (Windows only).
#   rapor.docx -> rapor.doc / rapor.rtf / rapor.odt   (Word)
#   synthetic deck -> sunum-office.pptx / .ppt / .odp (PowerPoint)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot

$word = New-Object -ComObject Word.Application
$word.Visible = $false; $word.DisplayAlerts = 0
try {
    $d = $word.Documents.Open("$here\rapor.docx", $false, $true)
    $d.SaveAs2("$here\rapor.doc", 0)    # wdFormatDocument97
    $d.SaveAs2("$here\rapor.rtf", 6)    # wdFormatRTF
    $d.SaveAs2("$here\rapor.odt", 23)   # wdFormatOpenDocumentText
    $d.Close($false)
} finally { $word.Quit() }

# A small chart-like PNG so the deck contains a real picture.
Add-Type -AssemblyName System.Drawing
$png = Join-Path $env:TEMP 'docsapp-sample-chart.png'
$bmp = New-Object System.Drawing.Bitmap 480, 270
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::White)
$colors = '#2563EB', '#16A34A', '#EA580C', '#DC2626'
$heights = 120, 200, 160, 90
for ($i = 0; $i -lt 4; $i++) {
    $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($colors[$i]))
    $g.FillRectangle($brush, 40 + $i * 110, 250 - $heights[$i], 80, $heights[$i])
}
$bmp.Save($png, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()

$pp = New-Object -ComObject PowerPoint.Application
try {
    $deck = $pp.Presentations.Add(0)   # msoFalse: no window
    $s1 = $deck.Slides.Add(1, 1)       # ppLayoutTitle
    $s1.Shapes.Item(1).TextFrame.TextRange.Text = 'DocsApp Sunum Testi'
    $s1.Shapes.Item(2).TextFrame.TextRange.Text = 'Eski PowerPoint (.ppt) görüntüleme — çğışöü'
    $s2 = $deck.Slides.Add(2, 2)       # ppLayoutText
    $s2.Shapes.Item(1).TextFrame.TextRange.Text = 'Gündem'
    $s2.Shapes.Item(2).TextFrame.TextRange.Text = "Satış sonuçları`rMüşteri geri bildirimleri`rSonraki çeyrek hedefleri"
    $s3 = $deck.Slides.Add(3, 11)      # ppLayoutTitleOnly
    $s3.Shapes.Item(1).TextFrame.TextRange.Text = 'Bölgelere göre satış'
    $s3.Shapes.AddPicture($png, 0, -1, 60, 140, 360, 202) | Out-Null
    $box = $s3.Shapes.AddShape(1, 470, 160, 200, 80)  # msoShapeRectangle
    $box.Fill.ForeColor.RGB = 0x6E760F  # BGR of #0F766E
    $box.TextFrame.TextRange.Text = 'Toplam +%12'
    $s4 = $deck.Slides.Add(4, 11)
    $s4.Shapes.Item(1).TextFrame.TextRange.Text = 'Tablo'
    $table = $s4.Shapes.AddTable(3, 3, 60, 140, 600, 120).Table
    $cells = @(('Bölge', 'Ç3', 'Ç4'), ('Marmara', '4.820.000', '5.250.000'), ('Ege', '2.115.500', '2.410.000'))
    for ($r = 1; $r -le 3; $r++) { for ($c = 1; $c -le 3; $c++) { $table.Cell($r, $c).Shape.TextFrame.TextRange.Text = $cells[$r - 1][$c - 1] } }
    $deck.SaveAs("$here\sunum-office.pptx", 24)  # ppSaveAsOpenXMLPresentation
    $deck.SaveAs("$here\sunum-office.ppt", 1)    # ppSaveAsPresentation
    $deck.SaveAs("$here\sunum-office.odp", 35)   # ppSaveAsOpenDocumentPresentation
    $deck.Close()
} finally { $pp.Quit() }
Remove-Item $png -ErrorAction SilentlyContinue
Get-ChildItem "$here\rapor.*", "$here\sunum-office.*" | Select-Object Name, Length
