# Install EQ Companion Quest Edition

You need 64-bit Windows 10 or Windows 11. Quest Edition installs for your Windows account. You can keep Community Edition and EQ Companion AI installed.

1. Open the [Quest Edition download page](https://github.com/cadetmedia/everquest-companion-AI/releases/tag/quest-stable). Use the download link at the top for the current installer. Save **SHA256SUMS.txt** from the same release.
2. This release is unsigned. Windows may show an unknown publisher warning. In PowerShell, open the folder containing the downloads and check the file against the published hash.

   ```powershell
   $hash, $file = (Get-Content .\SHA256SUMS.txt -Raw).Trim() -split '\s+', 2
   (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash -eq $hash
   ```

   The result should be **True**. Stop if it fails or the source is unfamiliar. This check verifies the download matches the published bytes. It does not authenticate the publisher.
3. Run the verified Setup file. Launch **EQ Companion Quest Edition** from the Start menu or the desktop.
4. In EverQuest Legends, type `/log on`. Select your game folder under **Preferences** if it was not detected.

## Updates and removal

New versions use the **quest-stable** feed. Select **Restart to update** when prompted. You can disable automatic updates in **Preferences**.

To uninstall, use Windows Settings → Apps → EQ Companion Quest Edition. Choose whether to keep your Quest Edition settings. Other editions have separate folders.
