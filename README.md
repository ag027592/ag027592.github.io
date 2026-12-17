# Huang-Cheng Chou — Personal Website

Source for [huangchengchou.com](https://huangchengchou.com), a static site with no build step or dependencies.

Covers selected work with playable demos, impact, a full academic CV, selected publications, experience, and awards for Huang-Cheng Chou, a Postdoctoral Researcher at National Taiwan University's AI Center of Research Excellence (NTU AI-CoRE), with prior research at USC SAIL.

## Local preview

Open `index.html` directly, or serve the folder:

```bash
python -m http.server 8080
```

Then visit http://localhost:8080

## Files

| File | Role |
|------|------|
| `index.html` | Home: selected work with demos, impact, direction, publications, experience, recognition |
| `cv.html` | Full academic CV (appointments, awards, service, complete publication list) |
| `assets/Huang-Cheng_Chou_CV.pdf` | Printable CV for sharing with recruiters; generated from `cv.html` |
| `styles.css` | Layout and visual system |
| `main.js` | Waveform hero animation and scroll reveals |
| `CNAME` | Custom domain mapping for GitHub Pages |

## Updating the CV PDF

Keep `index.html` and `cv.html` consistent when updating appointments, publication statuses, or dated Scholar metrics. Open the updated `cv.html` in Chrome, wait for its fonts to load, and print to PDF using the site's Letter print layout, with browser headers and footers disabled. Check every page for clipping and awkward page breaks, then save the same PDF to both `assets/Huang-Cheng_Chou_CV.pdf` and the legacy `assets/resume.pdf` download path.

## Deployment

Published by GitHub Pages from the `main` branch at the repository root. Because the repository is named `ag027592.github.io`, it serves as the user site; the `CNAME` file maps it to the custom domain.
