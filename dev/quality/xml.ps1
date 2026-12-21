param([switch]$Write)
$ErrorActionPreference='Stop'
$root=Join-Path $PSScriptRoot '../../Shike/app/src/main'
$files=@(Get-Item -LiteralPath "$root/AndroidManifest.xml", "$PSScriptRoot/../qaapp/AndroidManifest.xml", "$PSScriptRoot/../flow/AndroidManifest.xml")
$files+=Get-ChildItem -LiteralPath "$root/res" -Filter '*.xml' -File -Recurse
$settings=[Xml.XmlWriterSettings]::new()
$settings.Indent=$true
$settings.IndentChars='    '
$settings.NewLineOnAttributes=$true
$settings.NewLineChars=[string][char]10
$settings.Encoding=[Text.UTF8Encoding]::new($false)
$settings.OmitXmlDeclaration=$true
$updated=0
foreach($file in $files){
    $raw=[IO.File]::ReadAllText($file.FullName).Replace([string][char]13,'')
    $doc=[Xml.XmlDocument]::new()
    $doc.XmlResolver=$null
    $doc.LoadXml($raw)
    $stream=[IO.MemoryStream]::new()
    try{
        $writer=[Xml.XmlWriter]::Create($stream,$settings)
        try{$doc.Save($writer)}finally{$writer.Dispose()}
        $out=$settings.Encoding.GetString($stream.ToArray()).TrimEnd()+[char]10
    }finally{$stream.Dispose()}
    if($raw -cne $out){
        $updated++
        if($Write){[IO.File]::WriteAllText($file.FullName,$out,$settings.Encoding)}
        else{Write-Output $file.Name}
    }
}
Write-Output ("Checked " + $files.Count + " XML files, differences: "+$updated)
if(!$Write -and $updated){throw 'Run ./dev/quality/xml.ps1 -Write to format XML'}
