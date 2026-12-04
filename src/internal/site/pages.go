package site

import (
	"bytes"
	"errors"
	"html/template"
	"io/fs"
	"os"
	"path/filepath"

	"huepattl.de/unterlumen/internal/channels"
)

// textPage is one of the site's root pages written from a Markdown field of
// the channel: About, Legal (the imprint) and Privacy.
type textPage struct {
	File        string // file name at the site root
	Title       string // heading and <title>
	Description string // <meta name="description">, before the site title
}

var (
	aboutPage   = textPage{File: "about.html", Title: "About", Description: "About"}
	legalPage   = textPage{File: "legal.html", Title: "Legal Notice", Description: "Legal notice for"}
	privacyPage = textPage{File: "privacy.html", Title: "Privacy", Description: "Privacy notice for"}
)

var siteTextPageTmpl = template.Must(template.New("sitetextpage").Parse(`<!DOCTYPE html>
<html lang="en" data-default-theme="{{.DefaultTheme}}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{{.Page.Title}} | {{.SiteTitle}}</title>
<meta name="description" content="{{.Page.Description}} {{.SiteTitle}}">
<link rel="stylesheet" href="assets/style.css">
<script src="assets/toggle.js"></script>
</head>
<body>
<header>
  <div class="site-masthead">
    <div class="site-brand">
      {{- if .Nav.LogoExists}}
      <img class="site-logo" src="{{.Nav.LogoPath}}" alt="" loading="eager">
      {{- end}}
      <a class="site-name" href="index.html">{{.Nav.SiteName}}</a>
    </div>
    <div class="header-actions">
      <button id="theme-toggle" class="theme-btn">Dark</button>
    </div>
  </div>
  <div class="page-title">
    <a class="site-back" href="index.html" title="Back to albums"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-4px"><polyline points="15 18 9 12 15 6"/></svg></a>{{.Page.Title}}
  </div>
</header>

<main>
  {{- if .AvatarExists}}
  <div class="about-layout">
    <img class="about-photo" src="assets/avatar.jpg" alt="Portrait">
    <article class="prose">{{.Content}}</article>
  </div>
  {{- else}}
  <article class="prose">{{.Content}}</article>
  {{- end}}
</main>

<footer>
  <span>Built with <svg width="13" height="13" viewBox="0 0 24 24" fill="var(--accent)" aria-hidden="true" style="vertical-align:-1px"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg> <a href="https://huepattl.de/products/unterlumen" target="_blank" rel="noopener">Unterlumen</a></span>
  {{- if and .Nav.HasAbout (ne .Page.File "about.html")}}<a href="about.html" style="color:var(--text-muted);text-decoration:none;font-size:.75rem">About</a>{{end}}
  {{- if and .Nav.HasImprint (ne .Page.File "legal.html")}}<a href="legal.html" style="color:var(--text-muted);text-decoration:none;font-size:.75rem">Legal</a>{{end}}
  {{- if and .Nav.HasPrivacy (ne .Page.File "privacy.html")}}<a href="privacy.html" style="color:var(--text-muted);text-decoration:none;font-size:.75rem">Privacy</a>{{end}}
  {{- if or .Nav.ContactEmail .Nav.ContactURL}}
  <div class="footer-contact">
    {{- if .Nav.ContactEmail}}<a href="mailto:{{.Nav.ContactEmail}}">{{.Nav.ContactEmail}}</a>{{end}}
    {{- if .Nav.ContactURL}}<a href="{{.Nav.ContactURL}}" target="_blank" rel="noopener">{{.Nav.ContactURL}}</a>{{end}}
  </div>
  {{- end}}
</footer>
</body>
</html>
`))

// GenerateAboutPage writes about.html at the site root, or removes it when
// SiteAbout is empty.
func GenerateAboutPage(siteDir string, ch *channels.Channel, avatarExists bool, nav NavContext) error {
	return writeTextPage(siteDir, ch, aboutPage, ch.SiteAbout, avatarExists, nav)
}

// GenerateImprintPage writes legal.html at the site root, or removes it when
// SiteImprint is empty.
func GenerateImprintPage(siteDir string, ch *channels.Channel, nav NavContext) error {
	return writeTextPage(siteDir, ch, legalPage, ch.SiteImprint, false, nav)
}

// GeneratePrivacyPage writes privacy.html at the site root, or removes it when
// SitePrivacy is empty. The text is the owner's alone; Unterlumen adds none.
func GeneratePrivacyPage(siteDir string, ch *channels.Channel, nav NavContext) error {
	return writeTextPage(siteDir, ch, privacyPage, ch.SitePrivacy, false, nav)
}

// writeTextPage renders markdown into page, or removes the page when the
// text is empty, so that a field emptied in the settings takes its page
// away at the next publish or rebuild.
func writeTextPage(siteDir string, ch *channels.Channel, page textPage, markdown string, avatarExists bool, nav NavContext) error {
	path := filepath.Join(siteDir, page.File)
	if markdown == "" {
		if err := os.Remove(path); err != nil && !errors.Is(err, fs.ErrNotExist) {
			return err
		}
		return nil
	}
	defaultTheme := ch.SiteTheme
	if defaultTheme == "" {
		defaultTheme = "light"
	}
	var buf bytes.Buffer
	if err := siteTextPageTmpl.Execute(&buf, struct {
		Page         textPage
		SiteTitle    string
		DefaultTheme string
		Content      template.HTML
		AvatarExists bool
		Nav          NavContext
	}{
		Page:         page,
		SiteTitle:    ch.SiteTitle,
		DefaultTheme: defaultTheme,
		Content:      markdownToHTML(markdown),
		AvatarExists: avatarExists,
		Nav:          nav,
	}); err != nil {
		return err
	}
	return os.WriteFile(path, buf.Bytes(), 0o644)
}
