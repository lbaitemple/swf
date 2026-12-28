# SWF Player

A web page that plays Flash `.swf` files, made for GitHub Pages. Flash emulation comes from [Ruffle](https://ruffle.rs), which is included in the `ruffle` folder, so visitors don't install anything.

## Publish it

1. Create a public repository on GitHub.
2. Unzip this download. On the repository page choose **Add file > Upload files** and drag in everything *inside* the `swf-player` folder, so that `index.html` sits at the top level of the repository. Commit.
3. Open **Settings > Pages**. Under **Build and deployment** choose **Deploy from a branch**, then branch `main` and folder `/ (root)`. Save.
4. After a minute or two the site is live at `https://YOUR-NAME.github.io/YOUR-REPO/`.

## Add your SWF files

Upload them to the `swf` folder. On a `github.io` address, a public repository's files show up in the library by themselves (allow a few minutes after uploading).

Edit `swf/library.json` when you want to:

- set a title or the order:

  ```json
  {
    "repo": "",
    "files": [
      { "file": "sample-bouncing-ball.swf", "title": "Sample: bouncing ball" },
      { "file": "my-game.swf", "title": "My Game" }
    ]
  }
  ```

- list a game that has its own folder of extra files: `{ "file": "my-game/main.swf", "title": "My Game" }`. The movie looks for its extra files next to itself.
- use a custom domain: set `"repo": "your-name/your-repo"` so the page still knows where to look.
- use a private repository: list every file, because GitHub doesn't show private folders to visitors.

To remove the sample, delete `swf/sample-bouncing-ball.swf` and its line in `library.json`.

## Link to one movie

`https://YOUR-NAME.github.io/YOUR-REPO/?swf=my-game.swf` opens that movie directly. **Copy link** gives the same address. File names are case-sensitive.

## Try it on your computer

Opening `index.html` by double-clicking won't play anything, because browsers block Flash emulation in local files. From this folder run:

```
python -m http.server
```

and open <http://localhost:8000>.

## Good to know

- Files a visitor opens or drops on the page play in their browser and are not uploaded.
- Ruffle is still in development. Many movies work, but some don't, more often those made with ActionScript 3.
- GitHub's upload page accepts files up to 25 MB each. Use `git push` for larger ones (up to 100 MB).
- Publish only SWF files you made or have permission to share.

## Update Ruffle

Download the "selfhosted" build from <https://github.com/ruffle-rs/ruffle/releases> and replace the contents of the `ruffle` folder. This copy is version 0.8.0.

## Licenses

Ruffle is under the MIT or Apache 2.0 license (`ruffle/LICENSE_MIT`, `ruffle/LICENSE_APACHE`). The Familjen Grotesk font is under the SIL Open Font License (`fonts/LICENSE_FamiljenGrotesk.txt`).
