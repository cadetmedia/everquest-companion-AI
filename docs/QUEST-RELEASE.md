# Quest Edition releases

Use the `epic-quest-items` branch in `cadetmedia/everquest-companion-AI`. The original Community Edition scripts and tags belong to a different product. Do not use the AI edition's Latest slot for Quest Edition.

## Build and test

1. On the Quest Edition branch, update the source and run `npm version patch --no-git-tag-version` for the next patch. Commit the updated package files with the source and push.
2. Check **Quest Edition checks** and **Quest Edition Windows installer** in Actions. The installer workflow builds the Rust engine, packages the app with Electron Builder, checks the update metadata, silently installs on a Windows runner, and tests for a responsive window.
3. Download the **quest-installer** artifact from the successful Windows run for manual testing. Verify the SHA-256 checksum. Keep the installer, blockmap and metadata from the same run together.

## Publish a tested build

Use a separate commit to update the direct download link in the branch README and `.github/quest-release.json`. Set `version` to the package version, `commit` to the 40-character Git SHA of the tested source and `run` to that Windows installer run's numeric ID. The run ID is the last number in its Actions URL. The artifact expires after 14 days.

Pushing this file to `epic-quest-items` starts **Publish Quest Edition**. Publishing requires successful Windows installer and Quest Edition checks runs on the same source commit. If tests, type checking or lint fail, fix the source and use the new build. The publisher also verifies the branch, version and checksums. The first publication creates [quest-stable](https://github.com/cadetmedia/everquest-companion-AI/releases/tag/quest-stable). Future publications put each version's installer and blockmap there before replacing `quest.yml`. Existing installations check that file. Use the **Source for this build** link in the release notes for the active build's source. The channel tag stays on its first commit.

Keep the app ID, package name, settings folder, executable name, and feed stable. Use a higher version for a correction. Never replace an installer at an existing version. The release is unsigned. Code signing requires separate credentials.
