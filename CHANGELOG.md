# Changelog

*Last modified: 2026-12-28*
All notable changes to this project are documented in this file.

## [Unreleased]

## [0.28.2] - 2026-12-28

### Added
- **Deleting a photo asks about the galleries it is in.** A published gallery or website album has its own copies, so a photo deleted from the library stayed online without a word. *Marked for deletion* now names the galleries and offers to delete it and leave it there, or to take it out of them too: off the page and the download, on the upload host as well. If that fails, nothing is deleted. A photo with another copy in a library is not asked about.

### Fixed
- **The list of files that could not be deleted shows their names as text**, also when a name contains HTML.

## [0.28.1] - 2026-12-28

### Changed
- **Published galleries read like a comic**: row by row from left to right, the oldest photo first, on share-link galleries and website albums. Before, the photos ran down the left column first, in the order they were collected. The two photos of a row are equally high and neither is cropped; a photo added later goes where its date puts it, one without a date comes last. Galleries published before change when they are built again.

### Fixed
- **Moving photos into a folder with an umlaut or accent in its name on a share failed (macOS)**, even into one just made with *New folder…*: "Destination is not a valid directory", often after the first photo had arrived. The share lists such a folder by another spelling of its ö than was typed, and finds it by the typed one only for a moment. Every path from the interface now takes the spelling the disk lists, so moving, copying, renaming, deleting, exporting and opening such folders all find them.
- **Photos or videos missing from a folder with an umlaut or accent in its name (macOS).** A letter like ö has two spellings in Unicode, and a Mac lists a folder on a share by the other one than it was copied with. The library then held one folder twice, with the photos copied in Unterlumen in one and what a scan found in the other, and publishing could say the photos were "not in their folder any more". Files are now known by the spelling the disk lists, and the next scan of the folder or library brings the two together without reading the photos again.
- **A gallery's first publish said the link did not answer.** It asked the destination's start page, which a host for share links does not have; it now asks for the gallery itself, and Open in browser opens the gallery.

## [0.28.0] - 2026-12-21

### Added
- **Who is in a folder.** The info panel of a folder has a People section that folds: everyone in the photos below it, each with a face from that folder and the number of photos. The switch *Named · All* (remembered) adds the groups of faces that look alike and wait for a name. A row leads to the person, or to the group to name it. It shows in libraries, and in Folders for a folder inside a library.
- **Videos in galleries.** Share-link galleries and website albums take videos too: *Add to gallery…* works on them, and publishing makes a copy that plays in every browser (H.264, at most 1920 px), whatever the original is. The page shows the photos first and the videos below a line, each with a still frame and its length, and plays them in place; the count at the top leads to them. The place a video was taken is removed unless the destination keeps it. Needs ffmpeg.

### Changed
- Dependencies brought up to date: MapLibre GL JS 6.23.0 (a removed map gives its graphics memory back at once), goldmark 1.8.8. No known vulnerability affects this version.
- An upload to a website may take up to two hours instead of five minutes, and gives up after two minutes without progress.
- The download of a gallery is packed without compressing photos a second time.

## [0.27.1] - 2026-12-19

### Added
- **Print the open photo.** The full view's ⋯ has Print… (⌘P, Ctrl+P off a Mac), and the key itself prints the photo rather than the page: the photo alone, full size, fitted to the sheet, through the system's print dialog. The sheet takes the photo's orientation where the browser allows it (Chrome).

### Security
- **The container image takes ExifTool 13.69 from exiftool.org** instead of Debian's 13.25, which runs Perl code hidden in a photo when tags are copied from it, as Export with EXIF and Crop do (CVE-2026-151084); Debian has no fix for trixie yet. The download is pinned and checked against its published SHA-256. Outside the container, update ExifTool to 13.68 or later (`brew upgrade exiftool`).
- **The container image installs trixie's security updates for its base packages too**, not only for the programs it adds; the base image can lag behind trixie-security. FFmpeg, libheif and libde265 come in their patched versions from trixie-security (7.1.6, 1.23.7, 1.1.3).

## [0.27.0] - 2026-12-11

### Added
- **A histogram at the top of the info panel**, of the photo's brightness or of its red, green and blue (switch Brightness · RGB, remembered). Below it: brightness and whether the photo is low or high key, contrast, tonal range, how much of the shadows and highlights is clipped, colourfulness, colour cast (warm, cool, a green or magenta tint) and the main colours with their share. Measured in the browser from a thumbnail; nothing is sent or stored.

### Security
- **Go 1.27.5**, which fixes six vulnerabilities in Go's standard library that `govulncheck` found reachable, among them excessive allocations when parsing the destination avatar upload (GO-2026-7037 to 7039, 7049, 7051, 7052).

### Changed
- **Faster over the network, above all on a phone from the NAS.** Text answers are compressed: the statistics travel at a third to half their size, and the page's scripts, 3.8 MB on every load because nothing could tell the browser they were unchanged, now come once and are then confirmed in a few bytes. A folder's thumbnails are no longer sent and read again on every visit (ADR-0067).
- **Searching by camera, lens, film simulation or 35 mm focal length is two to five times faster**, and no longer runs a check per photo that could block a large library; the list of EXIF fields for the search opens in 0.03 s instead of up to 4 s.
- Dependencies brought up to date: SQLite driver modernc.org/sqlite 1.64.0 (faster reading of rows, statements no longer prepared again), MapLibre GL JS 6.22.0 (a removed map no longer stays in memory), D3 7.9.2, ONNX Runtime 1.32.0 for new installations of People and Things, golang.org/x packages and purego 0.11.3.
- **The info panel's sections fold the same way and remember it.** Every section, *All metadata* included, has one marker left of its title, pointing down when open and to the right when folded. A folded section stays folded for the next photo, when the panel is closed and opened again, and after a restart; a section never folded, a new one too, is open.

## [0.26.2] - 2026-12-07

### Added
- **Take photos out of a published gallery.** A share-link gallery's page shows the photos it holds — also those whose originals are deleted — and *Take out of the gallery…* removes the chosen ones from its page and download, deletes their copies here and on the upload host, and uploads the page again. Deleting an original, or publishing again, had kept a photo in the gallery and online.

## [0.26.1] - 2026-12-05

### Security
- **A website album's folder name from the shared album register or a sidecar was used as it stood.** A changed register file naming `../…` could have made "Rebuild site" remove folders outside the website. A name that would leave the albums folder is no longer used.
- **A draft added to an existing gallery took the gallery's ID from the request as a folder name.** One naming `../…` could have made a publish write outside the destination's folder. It is refused, when collected and again when built; a destination's name from an address is checked the same way before it becomes a folder.
- **The remote folder of an upload destination is checked** for what a remote shell would run (`$(…)`, `;`, quotes, line breaks): rsync hands it to the remote shell, which older rsync versions do not protect.
- The sitemap escapes the website's address (an `&` in it made the sitemap invalid), and the ZIP download names its file the way the other downloads do.
- **Moving a gallery trusted the gallery ID written in its `gallery.json`** for the folders it moved. A changed file naming `../…` could have made a move take a folder outside the destination's output folder. The move now uses only the checked ID from the address.

### Fixed
- **Exporting into a folder wrote over files.** Two photos of one name — `IMG_0001.jpg` from two folders, the HEIF and the JPEG of one shot — left one export, and exporting a JPEG into its own folder replaced the original with its smaller, stripped copy. An export now never writes over a file: the second is `IMG_0001 (2).jpg`. The ZIP's names ignore letter case the same way.
- **Batch rename could overwrite photos and sidecars.** On macOS and a NAS share "A.jpg" and "a.jpg" are one file, and a sidecar belongs to the name before the extension, so "X.jpg" and "X.heic" shared one: two new names of that kind overwrote a photo or a sidecar. Both now count as one name and get a number; the HEIF and the JPEG of one shot may keep sharing theirs. A new name whose sidecar is another photo's is refused.
- **Renaming one photo overwrote another photo's sidecar** (A.jpg renamed to B.jpg beside B.heic); it is refused now. A rename that only changes letter case (img.jpg → IMG.jpg) works, where it was refused as "already there".
- **Moving or renaming one photo of a HEIF + JPEG pair took the shared sidecar from the other.** The other keeps it; the photo going takes a copy. A photo whose sidecar would land on another photo's at the destination is not moved, instead of moving and leaving its sidecar behind.
- **Moving or copying a folder into one of its own folders** copied it into itself again and again until the path was too long. It is refused.
- **Publishing two photos of one name into one gallery** wrote one file over the other, and the gallery showed one of them only. The second is named `…_2.jpg`.
- A copy keeps the date its file was last changed, which sorts photos without a date in their EXIF.

## [0.26.0] - 2026-12-05

### Added
- **Turn a photo in the viewer.** R turns it right, Shift+R left, and the ⋯ menu has Rotate right, Rotate left and Turn upside down. A JPEG turns without loss: only its orientation tag changes. PNG, WebP, GIF and HEIF have their pixels turned and are written anew, as a crop is — HEIF on a Mac only, where the items say so elsewhere — and the faces marked in the sidecar turn with them. A library shows the turned photo at once. See ADR-0065.
- **Things learn from your removals.** When you take a thing away from three photos of a library with ×, that library asks the model to be surer of it in the photos it looks at from then on. Statistics › Things lists what each library learned, with Undo, and *Review past photos…*, which shows the photos already tagged that the model was no surer of, all marked to lose the tag; click one to keep it, then confirm. Nothing changes on past photos without that. See ADR-0066.
- **Move a gallery to another destination.** A share-link gallery's page has *Move to another destination…*, which offers the destinations that upload to the same place under the same address — so the link already shared stays the same — and says for every other one why not. The gallery's folder, the records in its photos' sidecars, the library's keys and photos still waiting to be added all move; nothing is uploaded or deleted on the host. The destination left empty is offered for deletion, never deleted. This merges the one-gallery destinations made before a destination could hold many.
- **A privacy page for websites.** A website destination's settings have a Privacy notice field beside the imprint. Its Markdown becomes `privacy.html`, linked in the site's head and in the foot of every page, albums and unlisted ones included. Unterlumen writes no text of its own: what the server hosting the site records is the owner's to describe.

### Fixed
- **A folder on a share that is not mounted was an "invalid path".** When a NAS share had dropped — after sleep or a change of network, while the Finder still shows the server — choosing a library on it, opening its folder or one of its photos said "invalid path", which read like a fault of Unterlumen. It now says the folder is not there and to connect the share or disk, and the folder picker marks such a library before it is clicked. A path out of the served folder is still refused as before.
- **People and Things could not be turned on.** ONNX Runtime, which runs their models, was downloaded from Microsoft's releases on GitHub, which have answered 404 since mid-November. It now comes from Microsoft's package on PyPI, the same version, checked by its checksum. *Your data* says so. Installations that have it already keep it.
- **The desktop app seemed to do nothing when its port was taken.** Another program on port 8090 made it quit with a line in a log nobody sees. It now takes the next free port and says so in its log; opened a second time, it opens a window to the one already running instead. Settings the browser keeps per address (the filter, the language) start anew on another port.
- **Crop in a library changed the wrong file, or none.** The viewer sent the photo's path inside its library, which the server read as a path inside the served folder; now it looks up the photo's file first. A cropped library photo also has a working address again, and a cropped photo opened again in the same page no longer shows the uncropped one from the browser's memory.

### Changed
- **Match with the folder is now Update** (*Aktualisieren*) — on a library's row, in Edit library and in a folder's ⋯ menu: what to press after copying or deleting files in the Finder. Its message, and those of the other runs a folder's menu starts, are whole sentences in the interface's language; "Der Index wird abgeglichen mit this folder" was half English.
- **Error messages from the server in German.** With the interface in German, the messages a user meets — a sidecar that cannot be written, a library being scanned, a gallery that cannot move, a missing helper program — and the system's causes behind them (no permission, no space left) appear in German too. Rare messages stay English; the log stays English.
- **Looking at photos leaves a NAS usable.** On Linux, the passes that find things and faces and measure a photo's look run their threads at a lower priority (nice 10), so browsing, file sharing and other services come first during a first pass over a large library.
- A website's About, Legal and Privacy pages link each other in their foot, and a page whose text is emptied in the settings is removed at the next publish or rebuild instead of staying on the site.

## [0.25.3] - 2026-11-15

### Changed
- **A slideshow of a folder takes its subfolders.** With nothing selected, Slideshow shows the folder's photos and those of every folder below it, so a folder that holds only folders has one too. Cmd/Ctrl+A selects the folders with the photos (in Organize still only the photos, which go to a target); Mark for deletion and Export still take the photos first.

### Fixed
- **A library check removed photos added while it ran.** A check of a shared library — at start and every half hour — reads the list of files first and settles at the end, on a share half an hour later. Photos added meanwhile were not in that list, so the check took them out of the library although their files were there; a gallery being published from them then failed with "photo not found". Before a photo or path goes, the check now looks for its file on the disk.
- **Select all in the filter's results took only what had been scrolled to.** The results come in pages of 100, and Select all, Cmd/Ctrl+A and a slideshow without a selection stopped at the pages read so far. They now read the rest first, so a slideshow is as long as the results.
- A slideshow of folders left out hidden files and folders the folder view does not show either: the `._` files a Mac leaves on a NAS, `.unterlumen-shared`.
- **A cropped photo opened again showed the uncropped one.** The browser was allowed to keep a HEIF photo's full-size picture for an hour without asking, and guessed for JPEGs from the file's age — often days. The crop is written under the same address, so the viewer showed the old picture again once it was opened anew, while the thumbnails were already right. The browser now asks each time and gets a short "unchanged" while the file is as it was. The same holds for a library's thumbnails, which the browser kept for a day.

## [0.25.2] - 2026-11-13

### Fixed
- **A phone on its side stays a phone.** Turned sideways, a phone is wider than 700 px and got the desktop's sidebar, toolbar and info column, with the photo in a corner a quarter of the screen in size. A low touch screen now keeps the phone's layout: the tab bar, the one-row heads, and rows of photos that fit the low screen twice.
- **The viewer on a phone on its side shows the photo alone**, over the search and the tab bar. A tap brings the toolbar and the arrows over it, the next tap takes them away; a swipe moves through the set as before, and Info still comes from below.

### Security
- Built with Go 1.27.4, which fixes a crash of the HTTP server (GO-2026-6859, `net/http`) and other security issues in the toolchain. `govulncheck` finds nothing else in the code or its modules.

## [0.25.1] - 2026-11-04

### Changed
- **Memories are one sheet.** Each memory is a collage without gaps whose photos take posters, panoramas, squares or their own shape by chance, side by side in bands. The order changes on every visit, and Shuffle lays the sheet out anew. A memory shows three to seven photos; a person or a month shows some of its years instead of every one; no photo appears twice. See ADR-0064.

### Fixed
- Memories: a memory's page no longer drops the filter's Kind, answers only for today's date in earlier years, and an address it cannot read opens the sheet. A change of filter while loading can no longer bring back the older answer.
- Memories notice a look measured again, keep the photos of four filters instead of every one, and work out a day's memories once for the sheet and every page.

## [0.25.0] - 2026-11-03

### Added
- **Memories, a new place under Explore** (`#memories`), also the sixth tab on a phone. See ADR-0064.
  - On this day shows a row for each earlier year with photos on today's date.
  - Below it are at most four cards: a trip that began around today in an earlier year, a person with a birthday in the next seven days (or with photos in several years), this month in earlier years, and five rediscovered photos a day from the rarest 5 %.
  - Photos are chosen by who and what they show, never by stars. Screenshots, documents and failed photos are left out. Each moment gives one photo, and photos with named people come first, then rare ones.
  - The choice stays the same through the day. Each row and card opens a page with its photos.
  - Memories follow the shared filter except its months. Nothing is stored.

### Changed
- On a phone the tab bar's places now share the width by the length of their names, so six fit side by side in German too.

## [0.24.1] - 2026-11-03

### Changed
- **Statistics open in about a second instead of nine.** Measured on six libraries of 49,500 photos. The overview opens in 1.1 s instead of 9 s, and every topic within 0.4 s instead of up to 13 s.
  - Statistics, the Map and the Timeline read through connections of their own, beside the one that writes. Their requests no longer wait for each other or for a scan.
  - The counts read photos from their indexes rather than from each photo's row.
  - A photo's width, height and place are columns of their own. The Map, the Timeline and the search by frame shape get faster too.
  - The meaning cloud finds its axes from a sample of 4,096 photos.
  - After a start and after every scan, Statistics are worked out in the background before anybody asks.
  - The first start after the update fills the new columns of each library once. The largest takes a few seconds.
  - The app now uses less memory: 161 MB instead of 409 MB after the same clicks.
- **Switching topics in Statistics no longer asks for the filter's choices again.**
- **Dependencies updated.** modernc.org/sqlite 1.61.1: prepared statements are no longer planned again on every run, and a cancelled request stops waiting. goldmark 1.8.7: tabs in indented code blocks are parsed correctly. MapLibre GL JS 6.16.0: on phones the map survives a lost graphics context and keeps loading after iOS stopped its workers. D3 7.9.1: dependencies updated, with the same functions as before.

### Fixed
- **Statistics: People show a naming, hiding or newly found face at once.** Until now the newer People counts kept the names they had until the next scan.
- **Statistics: switching to another topic no longer shows the previous one's charts under the new heading while it loads.** The page empties and says it is counting; a change of the filter within a topic fades what is shown until the new counts are there.

## [0.24.0] - 2026-11-02

### Added
- **Statistics: Weekday and hour.** Time shows the photos per weekday and hour of the day as one grid; a cell shows the photos of that hour on that weekday.
- **Statistics: Countries and Cities.** Places counts the photos per country and city their IPTC fields name; a bar shows its photos. Without any, the chart says where they come from.
- **Statistics: Cataloguing.** A new topic. **Completeness** shows, for title, description, keywords, GPS position, country, named people and stars, how many photos have each and how many lack it; a click on "without" shows exactly those photos, to select and take to Metadata.
- **Statistics: about twenty-five more views, arranged by theme.** Equipment: phone or camera, the life lines of cameras and lenses, how each zoom is used, white balance. Exposure: exposure time, how bright the scenes were (EV at ISO 100), the risk of shake per lens, flash and exposure compensation over time. Time: sessions and the largest ones, year against year. Frame: aspect ratio in detail, portrait or landscape per camera, cropped photos over time. Colour: how colourful each film simulation or camera makes the photos, the colours through the day, and the **palette space** in 3D (each photo's three largest colours as a triangle). Places: journeys away from home, and the **density landscape** in 3D (columns on the world map). Cataloguing: stars over time, keywords, own fields. People: not seen for a while, who where, who with what. Things: through the year, by place, and the **meaning space** in 3D (photos placed by what they show). Every view shows its photos on a click, exactly those it counted; the overview stays as quick as it was (ADR-0062).
- **Keywords are indexed.** The keywords beside a photo (its sidecar, a video's NFO) or in its own XMP reach the library index, as a list. Every sidecar is read once again on the next scan.

### Fixed
- **What is written in Metadata, the info panel or with the stars reaches the library filter, the statistics and the search at once.** They kept what they had worked out before until a scan found some other change, so a country written in Metadata was missing from the filter.
- **The "(no lens)" cell of Camera and lens shows only the photos without a lens tag**, not all of the camera's.

## [0.23.0] - 2026-11-02

### Added
- **Metadata: a place to change what photos and videos say about themselves.** Select photos in Folders, Organize, a library or the viewer and choose **Edit metadata…**. You can change the date taken, title, description, keywords, creator, copyright and rating. **Write to** is always at the top and is chosen for each change. **Sidecar (XMP · NFO)** writes beside the files and leaves them byte for byte as they are; a video gets an NFO file as Kodi and Jellyfin read it. **File (EXIF)** writes into the photos themselves, and says first that this changes them and their ID in a library. Fields the files disagree on say "Several values" and are left alone unless changed. Keywords are added or removed, never replaced. Every value says where it came from: the sidecar, the NFO file, the file or its name (ADR-0060).
- **The date taken of many photos at once.** In Metadata, **Set the day** puts every chosen photo on one day and keeps each one's own time of day. **Shift** moves them all by days, hours and minutes and keeps the time between them. Each file shows its date before → after, and files without a date are named and left as they are.
- **Stars.** The keys 1–5 give the selected photos in Folders or a library, or the photo in the viewer, that many stars; 0 takes them away. The stars in the info panel and in the viewer's toolbar can be clicked too. The rating is written to the sidecar beside the photo, or to a video's NFO file, so the file stays as it is and keeps its ID in a library. A rating the camera or Lightroom wrote into the file is read too, and one beside the file wins. Tiles show the stars when Details is on, and the list has a Rating column. The library filter has a **Rating** choice: Doesn’t matter (the default) · ★ or more … ★★★★ or more · ★★★★★ · Not rated.
- **IPTC fields in Metadata.** Where a photo was taken (sublocation, city, province or state, country, country code), its headline and event, its origin and rights (credit line, source, usage terms, web statement, instructions, job ID), and the people and organisations shown. They are written into the sidecar, into the file (XMP and IPTC) or into a video's NFO file, under the names Lightroom and digiKam use. People and organisations shown are added and removed like keywords. The fields stand in groups that fold; a group empty in every chosen file starts folded, and a folded group says when it holds a change (ADR-0061).
- **Own fields in Metadata.** Key and value for what no standard names, for many photos at once. They are always written to the sidecar. **As keyword** also writes the field as a keyword, `ul:key=value`, or `ns:key=value` when the key has a namespace, so other programs find it; it follows when the value changes.
- **IPTC fields in the info panel.** The filled ones stand in a section of their own, grouped as in Metadata, and are edited in place; **Add a field…** adds another. A change is written beside the file, like the stars.
- **The info panel shows where each value lies.** A value that lies beside the file — in its sidecar, or a video's NFO file — carries a small **XMP** (or **NFO**) mark after its label; a value without one is in the file itself. Hovering the mark says what the file itself says under it, where that differs. The title is shown whether it is in the sidecar or the file, and description, creator and copyright stand in the panel's IPTC section instead of only under All metadata.
- **Title and own fields for photos in Folders.** The info panel shows and edits them for any photo, not only in a library; they are written to the sidecar, and a library that covers the photo follows.
- **Country from the GPS position.** In Metadata, the Location group fills Country and Country code from where each file was taken, offline, from Natural Earth's country borders built into the app, disputed areas as Germany sees them; nothing is sent anywhere. Each file shows its country in the preview; files without a position, or out at sea, are named and left as they are. The name is in the language of the app.
- **The library filter and the search find photos by IPTC fields.** Country, city, sublocation, event and the people and organisations shown are indexed, and the filter offers each as soon as one photo has it, and says where they come from while none has; a list such as "Ann; Bob" is found by each name. The search above every place suggests their values as you type, "Kiel · City", and opens Libraries with that filter set.
- **Metadata shows a thumbnail beside each file's name.**
- **A date in a sidecar or NFO file counts.** A date taken written beside a file, by Unterlumen or by Lightroom or darktable, is now the date the Timeline, the Map, Statistics and the info panel use. The info panel says "from the sidecar" beside it. The first scan after the update reads every sidecar once again for this.

### Changed
- **The number keys rate instead of opening places.** 1–5 and 0 set and remove stars. Places are reached from the sidebar; only `,` still opens Settings. In Organize the number keys still send the selection to the targets.

### Fixed
- **Libraries in the sidebar always opens the list of libraries.** It used to bring back the library opened last, which looked like the first one, from another place and from inside a library alike. The tab on a phone does the same. A library's own entry under it still opens that library.

## [0.22.1] - 2026-11-01

### Added
- **Folders can be renamed and marked for deletion.** Select a folder in Folders, Organize or a library, and the selection bar's **Rename…** and **Mark for deletion** take it; Rename takes one folder at a time and says so when several are selected. A renamed folder's photos keep what their library knew of them: faces, things, notes. A library's own folder, or one holding a library, is neither renamed nor deleted, and the reason is given.
- **A folder a delete leaves empty is offered for removal.** After deleting in Marked for deletion, the place names each folder that is now empty (files a system leaves, like .DS_Store, do not count) and asks: **Keep it** or **Remove folder**. A folder that received something in the meantime stays.

### Changed
- **Settings → Storage: the data folder can be tidied, not only read.** Each library has **Delete library…** in its row, asked in place as in the library's own dialog; the photos are not touched. Face recognition and Things have **Remove…**: the faces, names and things found stay, and People and Statistics download the models again. ONNX Runtime can be removed once neither needs it. Destination output stays, since Galleries is read from it, and its row says so. Every library's row used to repeat "Thumbnails, faces and the index of this library" and a link to Libraries; the sentence now stands once above the rows, and a row's name leads to its place. The sizes stand in one column.

### Fixed
- **A photo deleted in Finder or a shell stayed in its library after Scan for new photos.** Only the button in Edit library dropped photos whose files were gone; the one on the library's row and the one in a folder's ⋯ only added new photos. All three are now **Match with the folder** and do the same: add new photos, drop those whose files are gone, make missing previews. A photo moved or renamed inside the folder keeps what was known of it.
- **Deleting a photo in Folders left its XMP sidecar behind.** It now goes with the photo, unless a file of the same name, a RAW beside its JPEG or a Live Photo's video, still uses it. Deleting a library photo removed the sidecar even then; it now keeps it too.
- **A folder in a library marked with Backspace could delete the wrong folder.** Its path relative to the library was sent as if it were relative to the folder Unterlumen serves, which names another folder of the same name, or none. A library's folder is now deleted by where it lies on disk.
- **Moving or copying a folder into a library lost what the library knew of its photos.** The folder went to the index as one file; its photos are now moved one by one, keeping their faces, things and notes.
- **Duplicates named no library it could not reach.** A library whose disk or NAS was not connected was left out without a word, so the place could say "No duplicates" while it had not looked. It now names those libraries above the groups.

## [0.22.0] - 2026-10-31

### Added
- **Duplicates.** A new place under Cull finds the versions of one photo in all libraries, in one library and across them: identical files, the same picture scaled or saved again, and edited or cropped copies taken in the same moment. Bursts stay apart. Each group shows every version with its pixels, file size, format, name and path, the largest first, and **Show** narrows to one kind. **Mark for deletion** puts a version into Marked for deletion, where deleting it removes only that copy and keeps the other in its library (ADR-0059).
- **Organize: drag photos onto a target.** A photo in the selection takes the selection with it, one outside it goes alone; hold ⌥ when dropping to copy.
- **Organize: Add target… opens on your libraries.** It opens Unterlumen's folder picker on the list of libraries instead of the system's folder dialog, which knows none, so a library or a folder in it is two clicks away; Filesystem there reaches every other folder. On the list of libraries, Select waits until one is chosen.

### Changed
- **The library filter's Kind is a row of its own at its top: Photos and videos · Photos · Videos.** It was a chip under More filters, where it was hard to find. It overrules Videos hidden in the ⋯: asking for videos shows them.
- **Organize: Mark for deletion stands first and is always key 0.** Its key used to come after the last target and moved whenever a target was added, so the key that had sent photos to a folder could send them to the waste bin. The folders keep 1–9.

### Fixed
- **The count beside Marked for deletion in the sidebar sat at the top of its pill.** It was set to display inline whenever it changed, which undid the pill's centring; it is now the same pill as every other count.
- **A video's play and full screen buttons could not be clicked in the viewer.** The Prev and Next strips at the photo's edges reached down over the video's controls and took the click; for a video they now stop above them.
- **Arrow keys in Folders, a library and Organize.** Up and Down now go to the tile above or below, in folders as among photos; they moved to the previous or next tile only. Enter opens the folder the arrows moved to; it used to act on the folder clicked last.

## [0.21.0] - 2026-10-30

### Added
- **Videos.** Folders and libraries now list videos beside the photos. A video's tile shows its length and, while the pointer rests on it, plays a three-second silent clip, made once by ffmpeg and then cached. The viewer plays MP4, MOV, M4V and WebM (an iPhone's HEVC in Safari, and in Chrome and Firefox on a Mac). For MKV, AVI and MTS it says that the browser cannot play them and offers the file. The clip of an iPhone Live Photo is no longer a file of its own: the photo carries "Live" and plays it in the viewer. **Videos** in the ⋯ of Folders and of a library shows or hides them, remembered per browser, and the library filter, like the filter of Map, Statistics and the Timeline, has **Kind** (photos or videos). A library's card counts photos and videos apart. Videos get their date, place, camera and length from the file, so they appear in the Timeline and on the Map. They are never changed: crop, location, rename, export, galleries, faces and things are for photos (ADR-0058).

### Changed
- **A photo without a date taken in its EXIF takes the date its name gives**: "WhatsApp Image 2026-09-20 at 17.17.36", "IMG_20240704_142518", "2026-10-03_…". Such photos used to sort after every dated one, so the newest photos of a person seemed to be missing from the top of a search. The info panel says "from the file name" beside such a date; a date in the EXIF always wins. Photos already in a library are dated once, from the names the index has, when the app starts.

## [0.20.3] - 2026-10-25

### Fixed
- **Organize said "Moving…" long after the files were moved, and never how far it was.** The files went in one request, and that request also read every new photo into the library's index before answering — on a network drive one or two seconds a photo, with nothing to show meanwhile. More than five files now move or copy in the same progress dialog that setting or removing a location and deleting use: it counts them as they go ("40 of 90 files", with the file going now), can be cancelled, and reports at the end; a few files still go at once, with the line under the folder saying so. The answer comes as soon as the files are where they belong; adding them to the library's index follows in the background and shows in the status line ("Adding photos to “Chronologisch”", x of y), and the library's views are read again when it is done. A move within a library still keeps each photo's faces and things.

## [0.20.2] - 2026-10-24

### Security
- **Other web pages can no longer act through an open Unterlumen.** A page open in the same browser could send requests to it and delete, move or publish photos; requests that change something must now come from Unterlumen's own pages, and an installation that listens only on this computer answers only to this computer's names (ADR-0057).
- **A destination's settings can no longer run a program.** User, host and key file of an upload over SSH become arguments of ssh and rsync, and a value starting with "-" was read as an option of theirs; such values are now refused with a clear message.
- **Files among the photos that are not images are only downloaded**, never shown: an HTML or SVG file in a photo folder would have run as a page of Unterlumen.
- **Names from photos and files are shown as text everywhere**: file names in Marked for deletion, Export and the viewer, camera and lens names in the Statistics' tooltips, and error messages from the server could carry markup.
- **Security headers** (Content-Security-Policy, nosniff, no framing by other sites) and a timeout for slow clients.
- **Go 1.27.3**, which fixes a vulnerability in the standard library's certificate handling (GO-2026-6809).

### Added
- **The Map shows the world as a globe**, with countries at their true size, instead of the flat Mercator map that makes Greenland as big as Africa. Close up it turns into the flat map by itself. View: Globe · Mercator · 3D in the Map's head switches between them, and each browser remembers its choice. 3D tilts the map and stands its buildings up, in grey as in colour. The info panel's 3D now zooms in close enough for the buildings to stand. Equal Earth, which was asked for, is not among the projections the map library has (ADR-0039, addendum).

### Changed
- **Dependencies updated** after reading their release notes: MapLibre GL JS 6.11.2 → 6.15.0 (globe and clustering fixes, a workaround for Safari no longer loading tiles after the page was in the background), modernc.org/sqlite 1.59 → 1.61 with SQLite 3.54.1 (a query waiting for a lock now stops when its request is abandoned), golang.org/x/image 0.47, Playwright 1.64.1 for the tests.
- **Renaming and moving photos in a library no longer reads them again**: the library keeps what it knew and only takes the new path. On a network share that was seconds per photo, and the index could be left with the old names while it ran.
- **Reading the EXIF of a HEIC file over a network share is about seven times faster** (33 instead of 218 ms per photo): it no longer tries the JPEG reader first, which read the whole file, and reads 64 KB before it reads a megabyte.
- **Organize: Enter no longer moves photos.** It opens, as everywhere else; the number keys send the selection to a target.
- **Long functions split and large files divided by what they do** (Destinations, Galleries, Publish, the info panel, Folders, Libraries, the library filter), each function now within about 30 lines.
- **The README shows Things and the German interface**, in three new screenshots.

### Fixed
- **Organize moved the same photos twice** when a number key was pressed again, or held, while a move was still running — "2 moved, 32 did not: no such file". A move runs once; the result line shows that it is working and, at the end, what did not move and why as a short list.
- **Renaming or moving photos left the index on their old names**, so things, faces and publishing kept working from paths that were gone and wrote new sidecars under the old names beside the renamed photos (which had taken their sidecars along). A rename or move now updates the index at once without reading the photos again, and a sidecar is no longer written for a photo that is not there.
- **Publishing put an empty gallery online when no photo could be exported**, for example after photos were renamed outside Unterlumen, and showed every step as done. It now stops and says why ("… is not in its folder any more; scan the library"); photos that fail beside others are listed, and their step is marked as failed.
- **Enter did not count as a navigation key in German**, after the translation.
- **German that was still English**: the layout switch of Folders and libraries (Bündig · Raster · Liste), the colours of the filter and the Statistics (Rot, Petrol, Orange & Petrol…), dates written out ("25. Juli 2023"), the keys in Organize, the 3D views' descriptions, the export sizes of destinations, the map's zoom buttons and a few counts. Found by comparing every text on screen in English and German.

## [0.20.1] - 2026-10-24

### Added
- **The rest of Unterlumen speaks German too**: Destinations, Galleries, Publish, Export, Rename, the folder picker, Settings' helper programs and sharing, About, How Unterlumen works, Your data, No warranty and Licenses and thanks. What the server says it is doing in the status line ("„Archiv“ wird gescannt") is in German as well; messages from the server about errors stay English.

### Fixed
- **Removing the location of many photos said "Removing GPSd"** in the dialog's sentences, which made the past tense of a verb by adding letters. Each run now says how it ends in words of its own ("Location removed: 12 of 12 files").

## [0.20.0] - 2026-10-24

### Added
- **Unterlumen speaks German.** Settings → Language offers Browser, English and Deutsch; Browser, the default, follows the browser's language. This release covers Libraries, Folders, Organize, Map, Timeline, People, Statistics, the info panel, the viewer, the search and the filter. The rarely used dialogs follow; messages from the server stay English for now. See ADR-0056.
- **Things have names in German**, with words the search bar suggests: "Hund", "Fachwerkhaus", "Sonnenuntergang". A word that names no thing is matched to the nearest thing the model understands, when one is clearly nearest.
- **Each library chooses the language of its keywords.** Found things are written into the `.xmp` sidecars as keywords, which Lightroom, Apple Photos and other programs read, so a new library asks which language to use and says why. Edit library changes it later: Unterlumen then rewrites its own keywords, never yours, without running a model. A shared library keeps the choice for every installation.

### Fixed
- **Opening a library no longer waits behind a scan of another one.** The list of libraries follows every running scan on its card, and each time the list was drawn it opened another connection that stayed open until the scan ended — during a long check of a large library, a few visits took the browser's six connections, and a library stayed at "Reading the folder…". The list now lets go of them whenever the place is drawn anew; the scans go on.

## [0.19.1] - 2026-10-24

### Fixed
- **Two installations no longer find the same things side by side.** Both went through a library's photos in the same order, so after a new model both ran it on the same photos, and neither could take over from the other. Each pass now goes through the photos in an order of its own; each takes over what the other already wrote.

## [0.19.0] - 2026-10-24

### Changed
- **Things are found by Google's SigLIP 2 instead of OpenAI's CLIP** (ADR-0055). SigLIP gives each word its own probability, so a photo of nothing in particular — lens flare, blur, near black — no longer gets some thing that came out best: on the photos "helicopter" found with CLIP, it now finds only the helicopters. A thing is taken from a probability of 1 % and a tenth of the photo's best thing, at most five. The download is 690 MB instead of 447 MB and replaces the one before; every photo is looked at once again, and what one installation found, the other takes over. Apache-2.0, which settles the reservation about CLIP's model card.
- **Searching by words understands many languages**: "Hund am Strand", "perro en la playa" and "浜辺の犬" find what "dog on a beach" finds, whole sentences included.

### Added
- **Photo quality**: blurred, underexposed and overexposed photos are found as things of their own — filter by them, search for them (Thing: blurred), and sort them out. A photo whose quality is its most likely thing gets no other things. The Things topic of the Statistics shows them over time.

## [0.18.2] - 2026-10-24

### Changed
- **Unterlumen starts in Libraries**, on the desk as on a phone, where a bare address used to open Folders.
- **On a phone, Statistics has the place Folders had in the tab bar**: Libraries, Map, Timeline, People, Statistics. Folders stays reachable through its links.
- **On a phone a place's head is one row**, so the photos keep the screen: title and count, the place's one setting as a small select (Map's Grey · Colour, the Timeline's Rows, the Statistics' Periods), the place's sentence behind a round "i", and ⋯. What does not fit is cut short, the count before the name. The desk keeps its heads as they were.
- **On a phone a search shows its photos.** The filter, which covers the screen there, stays closed; its button counts the conditions.
- **What one installation found is taken over by the other, vector included.** The things record in a sidecar now carries the photo's vector (`ul:ThingsVector`, 512 half-precision numbers, 1.4 KB), so the other installation takes things and words search over without running the models — the NAS no longer spends days on photos the Mac already looked at. A pass that only takes over never loads the models. The Mac writes the vectors it has into the sidecars that lack them, without running the models either.
- **One things pass at a time.** Each library's check started its own pass; side by side on the NAS they shared its cores and none came to an end.
- **A check reads only the sidecars that changed.** A sidecar's time and size are kept like a photo's; an unchanged one is not read again (it was read four times per photo per check), and a version that reads something new from sidecars reads each once again.
- **A check that changes nothing keeps the statistics.** Every check of a shared library — every 30 minutes — threw away what the statistics, the timeline and the filter had worked out; now only a change does.
- **The filter opens faster**: a library's EXIF field names are kept until it changes, and a library's properties are read with one query instead of seven.

## [0.18.1] - 2026-10-24

### Fixed
- **Folders no longer waits for a library's scan.** Every thumbnail in Folders asked every library's index which library the photo belongs to; while a library was being checked or scanned, those requests waited for it, filled the browser's six connections, and the folder's details waited behind them — minutes on a large library. Which library covers a photo is now told from the libraries' folders, kept in memory.
- **A folder's details no longer hold up the search.** The info panel walks the whole folder for its details — half a minute for a home folder — and every folder the selection passed went on walking after another was chosen. Those walks kept the browser's few connections, so a search waited minutes behind them. The panel now ends the request for what it showed before, and the walk stops with it.
- **A check that starts while things are being found no longer forgets them.** A sidecar the things pass wrote after the check had listed the folder was taken as lost, and its photo looked at again. The check now looks on the disk first.

## [0.18.0] - 2026-10-24

### Added
- **Things: animals, objects and scenes in your photos.** Statistics → Things offers Download and turn on (447 MB: OpenAI's CLIP and OpenCV's YOLOX, and ONNX Runtime unless People already has it). After that, every library is looked at on this computer — "Finding things in …" in the status line — for about 170 things: dog, cat, bird, car, boat, house, church, tree, forest, the sea, a beach, a sunset, food and more. Found things are written into each photo's sidecar as keywords (`dc:subject`), which Lightroom, digiKam and Apple Photos read too, with a record of which keywords Unterlumen wrote; your own keywords stay as they are. See ADR-0054.
- **A search above every place.** Type a name or a thing and choose it, or search by any words — "dog on a beach" — and Libraries opens with the photos, best match first for words, and the filter set to refine. `/` puts the cursor there from anywhere. `text`, `thing` in `GET /api/library/search`.
- **Filter by things** in the Map, the Timeline and the Statistics (the filter's Things), and in Libraries (Thing, and Shows for words).
- **Things in a photo's info panel**, each with × to take it away for good: the sidecar remembers, so no later pass finds it again.
- **Statistics: Things** — things met most, things over time, things together; a click shows the photos.

### Changed
- **ONNX Runtime is shared** by face recognition and things, in `onnxruntime/` of the data folder; it is moved there from `recognition/` on start.

### Fixed
- **A title written into another program's sidecar kept that program's data.** Where Lightroom or another program keeps everything in one description of a photo's sidecar, setting a title in Unterlumen replaced that whole description — its rating and keywords with it. The title is now changed in its own element.

### Changed
- **Show photos says what it looks for.** From a person's page, a gallery or a chart, the Libraries place used to show the list of libraries until the filtered photos came, as if nothing had happened. It shows "Finding the photos of Anna…" in their place now, after the usual 400 ms.

## [0.17.5] - 2026-10-23

### Added
- **Maybe Anna on a person's page**: the faces nobody named that look most like them, the likeliest first, in every library where the name is. Select the ones that are her and take them, or the ones that are not.
- **Who an unnamed face looks like, in a photo's info panel**: "Is this Anna?" under its name field, in the viewer too; Anna takes it, No says it is not.
- **Compare people in Statistics.** The People topic has Compare beside Periods: choose up to eight people, and Who appears most, People over time, Photos by age, Who with whom and Life lines show those, in that order and colours. With nobody chosen it is the people with the most photos, as before. The choice stays in this browser. Not the filter's People, which keeps only the photos with all of them.
- **Hidden faces can be shown again.** Waiting for a name links to "N faces hidden" in that library, and People's first page to those of all libraries; newest first, selected, Show again puts them back among those waiting for a name. Before, a face hidden by mistake could not be reached again. `GET /api/library/{id}/people/hidden`, `GET /api/people/hidden`, `POST /api/library/{id}/faces/show`.
- **Hiding, No's and covers follow to the other installation.** They are kept in `face-decisions.json` in the folder the installations share, beside `channels.json` and `people.json` — not in the sidecars, which say only who is in a photo — and each index follows the file after a scan, after a face pass and with every check of the shared libraries. A face is its photo's SHA-256 and its box, matched by overlap as names in the sidecars are. The first time, each installation puts the decisions it made before into the file, so none is lost. A shared folder that cannot be reached is an error, never an empty file: nothing hidden comes back. See ADR-0051, decision 15.
- **A No is kept.** No beside a suggestion, "This is not Anna" and Is instead each record that this face is not that person, so it is not suggested as them again. Naming the face Anna after all takes the No back. It stays on this installation, as hiding does. `POST /api/library/{id}/faces/not`, `GET /api/people/maybe`.

### Changed
- **Map and Timeline show their one setting in the head**: Map · Grey / Colour and Rows · 2 / 3 / 4, as a segment like a folder's layout, where each was the only entry of a ⋯.
- **A suggestion is a question with its answers beside it**: "Is this **Anna**? Yes · No", the name in the sentence and two buttons of one size, where the name was a button in the middle of the sentence.
- **A mixed group is named on its page, to the end.** A group's page starts from its suggestion ("Is this Paula? Paula / No", the name already in the field) and acts on the faces selected, or on all; after naming, the faces left stay on the page — with their own suggestion — until none is left. Before, naming 181 of 183 faces meant typing the name again and finding the smaller group in the list. `GET /api/library/{id}/people/groups/{grp}/suggestion`.
- **Suggestions are compared with a person's own faces**, the nearest three, not with the average of all of them, so a profile is measured against their profiles. On a library of 12 554 named faces this suggested the right person for 98 % of faces instead of 92 %, and a wrong one for 1 % instead of 5 %. Every face you name makes the next suggestions better. See ADR-0051.

### Fixed
- **A frame drawn over a hidden face names it.** Mark a face over a face that was found and hidden answered "There is a face there already; name it in the list", though the list does not show hidden faces.

## [0.17.4] - 2026-10-23

### Added
- **Mark a face that was not found.** A face in profile or half hidden was often missed and could not be named. In the viewer, the info panel's People section has Mark a face: drag a frame around the face on the photo, type who it is and press Return. It is then a face like any other, on the person's page, in filters and statistics, and as a cover; × removes it. Its name goes into the sidecar, so the other installation shows it too, and names Lightroom or digiKam gave to faces Unterlumen did not find now count as well. `POST /api/library/{id}/photo/{photoID}/faces` marks one. See ADR-0051.
- **People in the filter of Map, Timeline and Statistics**, as a library's filter has them: the filter's column has a People group, where a choice adds someone and × drops them; each also shows as a chip in the head. Several must all be in the photo. A person chosen in a chart's photos adds to those of the filter. Before, only a library's filter knew people.
- **End-to-end tests with real face recognition.** `face-recognition.spec.js` installs ONNX Runtime and the models through the app, finds and groups the faces in 64 photos of invented people (generated with Google Gemini, `e2e/faces/ABOUT.md`), names one, takes a face back and accepts the suggestion, marks a face the detector missed and filters Map, Timeline and Statistics to her. It runs on a server of its own (port 8086), so the other specs keep their photos; the GitHub workflow caches the download.
- **People in the README's screenshots**: everyone named, groups waiting for a name, a person's page and marking a face by hand, taken on the same invented people.

### Changed
- **Counts in tiles and cards are plain again.** A folder's tile in a library and a library's card read "1 721 photos · 2018–2026" in mono, like a person's card; the pill is kept for the count of a place or a control — the head, the Filter toggle, a link to groups waiting. A pill in every tile was as loud as the head's, and it indented its line; on a selected tile it vanished into the dark.
- **An age says what it is**: "8 years old" in a photo's info beside the name, under a person's name ("11 years old today") and in Statistics; "8 y" on the axis of Photos by age. It was a bare number. The birthday under a person's name reads 2015-05-12, like every other date.

## [0.17.3] - 2026-10-22

### Changed
- **One system for every place** ([ADR-0053](doc/architecture/adr/0053-one-system-for-every-place.md)). Every place opens with the same head: its title and how many there are, its actions and ⋯ on the right, what it is below. Folders and a library show the folder's name there, with *Libraries / Pictures / 2017* and the view in one row under it; a library no longer has a toolbar of its own and is no longer called Root — Statistics, Edit library… and Open in Folders are in its ⋯. A count stands once, in photos; the selection bar holds only actions.
- **A tool strip at the right edge of every place**, as in IntelliJ: one toggle per panel of the right-hand column — Filter, Info, Photos — with its glyph, its word and a count where it helps. The panel opens beside it, one at a time; its own head names it and hides it with the sidebar's panel glyph, where Done was. The heads hold actions only. Settings has no Done; the filter's results have no ×: they go when the filter has nothing set. Statistics gains a Photos toggle that shows every photo counted. On a phone the toggles float above the tab bar.
- **Counts look alike everywhere**: the number in a pill, then the word — "31 923 photos" in a library's row, a folder's tile, every head; thousands grouped with a narrow space that never breaks.
- **Map, Timeline and Statistics filter like a library**: the conditions as chips in the head, each dropping its own, the Filter toggle with their number, and the column to set them. The Timeline takes its span from the filter's Taken and has one band instead of two; the Map's style is in its ⋯.
- **Folders show what a library knows of them**: a folder a library covers shows its four photos, how many and the years, as in the library.
- **Dates read 2026-10-21 everywhere**, times without fractions of a second or zone (the zone is in All metadata); the filter's date fields take the same form.
- **A gallery is published or not**: "Not published" or "Published 2026-10-21", with a note where something is left ("built, upload missing" in the warning colour). Destinations is a list like Galleries.
- **The viewer's toolbar has three groups**: Back, the name and where you are; the zoom; Crop, Mark for deletion and ⋯. Film strip, full screen and the download are in ⋯; their keys stay. Its Delete button is called Mark for deletion, which is what it does.
- **Library maintenance is two buttons**: Scan for new photos (new photos, photos gone, missing previews) and Read everything again….
- **Export chooses in segments**, one row each for format, quality, size, metadata and where to; it keeps the EXIF without GPS by default where exiftool is there. Rename groups its tokens by kind without colours, offers the pattern used last and warns when a name would carry its date twice. Organize has one Add target… — the folder dialog makes new folders — and its keys are listed under the targets.
- **About has no sidebar entries of its own**; its page lists its topics. Only the most specific sidebar entry is filled. On a phone the place's explanation opens with Explain.
- **A person's faces are one list, newest photo first, across all libraries.** Their page showed a section per library, each newest first on its own; it is one grid now, by the date of the photo, whichever library it is in. Where they are in several libraries, a line says how many faces each holds, and the bar says which libraries a selection is in.
- **Which cover shows a person is settled.** Where a person is in several libraries, the cover chosen last, in whichever library, shows them on People, their page, on a phone, under Often with and in the statistics. Where nobody chose one, it is still the cover of the library with most of their faces. The face that shows them is the one marked Cover on their page.
- **Select all and Select none everywhere a selection is made.** Folders, Organize, a library, the filter's results, Marked for deletion, a person's faces and a group waiting for a name show both beside the count, which says how many are selected. Before, selecting all took ⌘A and worked only where photos are, and faces could not be selected all at once. On a person's page a selection may now span libraries; a change goes to each library, and one that fails is named.
- **A face leads to its photo and to where it is kept.** On a person's page, one face selected offers *Open photo* and *Show in library*, which opens the photo's library at its folder with the photo selected. Before, only a double-click opened the photo, and the way to its folder was hidden in the viewer's ⋯ menu.
- **Often with shows each person's face** beside the name, and says what the number means: *Often in photos together with · number of photos*.

### Fixed
- **An aperture the lens did not report showed as 0/1**; it is left out now.
- **A folder's info showed nanoseconds and a time zone** in Modified.
- **The list view cut file names short** with room to spare, and lost "In library …" when the layout changed.
- **Help text came in three sizes**; it has one now.
- **The viewer's zoom level had its arrow against its frame** and stood close to the photo counter; it has the arrow of every other choice in a row of buttons now, and room around it.

## [0.17.2] - 2026-10-20

### Fixed
- **Unterlumen stopped answering after a few pages with a person on a phone.** Looking for a person's photos made the library look through all of that person's faces again for every photo — minutes in a large library — and everything else waited behind it, a page left behind included. The search now finds a person's photos once, picks a page without reading every match's EXIF, and stops when the page that asked for it has gone. On the largest library a person's photos come in 0.2 s instead of minutes, and every search is faster.
- **Typing a name in the viewer's info panel closed the panel.** The viewer listened to its keys without asking whether you were typing, so I closed the info panel, F switched the film strip, H hid the interface, the arrows changed the photo and Backspace marked it for deletion while you typed a face's name. The viewer now leaves typing alone, as the rest of the app does.
- **Escape in a field did more than leave the field.** In Settings it left Settings, in Folders and Organize it went up a folder or cleared the selection — also when Escape was meant to close a name field's suggestions or cancel Organize's new folder. Escape in a field now only leaves the field; the next Escape does what it does elsewhere.
- **Faces at the edge of a photo had black bars.** A face's picture is cut from inside the photo now, a little off centre, instead of padded with black.
- **The viewer opened from People showed a long ID** instead of the photo's file name.
- **A face's preview covered the work.** It waits a little longer before it shows and keeps clear of the bar at the bottom of the page.

### Changed
- **People: one place to find, one to name.** People opens with everyone named in any library, a field to find them, and the libraries where groups of faces wait for a name, with how many. Waiting for a name lists a library's groups one per line, the name field beside the faces and a suggested name as a button of its own; a group's page starts with nothing selected and names all of them, or only those selected. A person has one page by name, with a foldable section for each library that has the name and all their faces: select faces to use one as the cover, give them to someone else in one step (*Is instead*) or send them back to the groups. Rename and Take the name away choose the libraries, all ticked, so two different people of one name stay apart. In a library without the name, someone who looks like them is renamed, or a group named, right there; libraries without a suggestion are one line. Every name field, also in the info panel, offers the names of all libraries. The explanation of People shows only until someone is named. Older People addresses lead to their new place.
- **A person's faces come newest first.** On a person's page, in a library and in All libraries, the faces are in the order of their photos, from the newest to the oldest, those without a date last — as their photos already were under Show photos and on a phone. They were largest first.

## [0.17.1] - 2026-10-19

### Added
- **Often with, on the computer too.** A person's page, in a library and in All libraries, names who is most often in the same photos, with how many; a click opens Libraries with both as Person chips, showing their photos together.

### Fixed
- **On a phone, choosing someone under Often with showed the sentence but no photos.** When a name was tapped while the person's photos were still loading — easily, over a slow network — the new request was turned away and the late answer thrown away as stale. Each choice now loads its own photos, and more come while the end of the page is in view.
- **A face's preview stayed behind on its own.** After choosing a cover, or when People redrew itself after a face pass, the preview of a face in its photo could stay on screen, often in the top left corner, in Safari: the face it belonged to was gone, and Safari does not say so. The preview now goes with its face.

## [0.17.0] - 2026-10-19

### Added
- **People on a phone.** The phone's tab bar has People instead of Galleries. It shows everyone named in any library, found as you type a name; a person's page shows their photos by year, when they were born, and who is most often with them — tap one to see the photos of both together. Nothing is named or managed on a phone, and the info panel there only says who is in a photo. Galleries, being publishing, is desktop work on a phone now.
- **Storage in Settings.** Settings shows what Unterlumen keeps besides the photos, part by part, as bars: the cache's previews and viewer images, each with its own Clear, and in the data folder each library's thumbnails and index, face recognition and destination output, with a link to where they are looked after. The installed app opens the cache or the data folder in Finder or the file manager.
- **People in all libraries.** People's library picker has *All libraries*: everyone named in any library, linked by name. A person's page there shows their faces from each library and Show photos across all of them, and for each library without the name, who there looks like them — someone named otherwise, or a group waiting for a name — with a link to name them there. It only reads: names are given and changed in each library, and a person's Rename and Take the name away now say which other libraries have the name.
- **Birthdays and ages.** A person's ⋯ menu gives them a birthday, kept by name in the folder your installations share, so it holds in every library and on your other installation; it is not written into the photos. The person's page says when they were born, the info panel shows each named face's age in that photo, Statistics has Photos by age (photos per year of life, a click shows them), and Life lines name the age in a photo.
- **People in Statistics.** A new topic counts named people, put together across libraries by name: who appears most, people over time, who with whom (the photos two people share), and photos by how many faces were found in them, in all and over time. Three 3D views: Face space places every face by what it looks like, in the colour of its person, so people stand apart and look-alikes close together; Circle of people draws people together by the photos they share; Life lines give the eight people with the most photos a lane through time, as high as their photos per period. A click shows the photos, of one person, of two together, or with a number of faces (new search parameters `faces_min` and `faces_max`).
- **A person's cover.** On a person's page, switch on one face and choose Use as cover; the face is marked Cover and shows the person on their card, also in All libraries. The choice stays on this installation, like hiding a face; if the face leaves the person, their largest face shows them again.

### Changed
- **The cache keeps within a limit.** 5 GB unless you choose another in Settings → Storage (or no limit); past it, the files used least recently go. Previews and viewer images now have a folder each; what older versions left at the top of the cache folder, never read again and never trimmed, is removed at the first start.
- **Folder previews** is the new name of Thumbnail quality, Fast and Sharp its choices, with a sentence that says what each does and that it only applies to Folders.

### Fixed
- **Clear cache deleted macOS's own cache.** It removed every file in the cache folder, among them the `Cache.db` macOS keeps there; it now removes only Unterlumen's files.
- **Helper programs named programs this system does not use.** On a Mac, Settings listed heif-convert (for Linux) as missing; it now names only what the system uses, and cwebp when WebP export needs it.
- **A sidecar is never half written.** Names, titles, fields and publication records were written into the XMP sidecar in place, so for a moment the file was empty or half there. A scan on the other installation reading it then briefly lost those names in its index, and the other installation writing the same sidecar at that moment could lose the rest of it, Lightroom's data included. Sidecars are now written beside the old one and put in its place in one step; a change the other installation made while writing is kept.

## [0.16.0] - 2026-10-19

### Added
- **People: faces found and named.** A new place under Explore (`#people`, key 0) finds the faces in a library's photos and groups the ones that look alike. Name a group in one line, or open it and switch off the faces that are someone else first; a new group that looks like someone already named asks "This is …". A person's page shows their faces, opens their photos, renames them and takes wrongly named faces away. Names go into each photo's XMP sidecar as Metadata Working Group face regions, readable by Lightroom, digiKam and your other installation; names other programs wrote there are picked up. Resting on a face shows it framed in its whole photo, for faces too small or too many to tell apart. The library filter has a Person chip — several narrow to the photos with all of them — and a person's Show photos opens it. A photo's info panel, also in the viewer, shows who is in it, names a face in one line and takes a name away; a person's ⋯ menu takes their name from all their faces. A name taken away or changed on one installation follows on the other at its next check; hiding a stranger stays on the installation where it was hidden. Face recognition runs on this computer with ONNX Runtime and OpenCV's YuNet and SFace models, downloaded once on request and checked against fixed checksums; the binary stays a single cgo-free file. New photos are looked at after each scan.

### Changed
- **The Linux binary needs glibc.** To load ONNX Runtime it is now linked against glibc's loader. It runs on Debian, Ubuntu, Fedora, Arch and Raspberry Pi OS as before; on Alpine (musl) or NixOS without nix-ld, use the container image.

## [0.15.7] - 2026-10-19

### Added
- **Shared libraries keep up on their own.** At start and every 30 minutes, each shared library is compared with its folder, shown as "Checking …" in the status line: photos the other installation added, deleted or edited, and titles, fields and galleries it changed, show without a click.

### Fixed
- **A photo whose location was set showed at its old place.** Setting a location, or cropping, rewrites the file; a scan then added the photo again and kept the old entry with the old location, so the Map kept showing it there. Now the edited photo replaces its old entry, and the next full scan of a library removes the entries earlier versions left. Drafts that named the photo before the edit still find it.
- **A library could be emptied while its share was not connected.** Rebuilding or cleaning up a library whose folder could not be reached — a NAS not mounted — took every photo out of it. A scan that cannot read every folder now takes nothing out and says why.
- **A gallery a photo was taken out of stayed in the other installation's library.** A scan only added the galleries a photo's sidecar named; it now also drops those the sidecar no longer names.
- **Scans of photos on a network share are about three times faster** when little has changed: a photo without a sidecar no longer costs two extra questions to the share.

## [0.15.6] - 2026-10-12

### Added
- **A photo can leave a files destination's gallery.** In the info panel, the gallery card of a files destination (an Instagram folder) has a ×. It takes the gallery out of the photo's sidecar and library and deletes the exported file from the destination's folder; the photo itself stays. Galleries and websites still keep their photos, since their pages show them.

### Changed
- **Files destinations name each file by when it was exported.** A file used to carry the date its gallery was first published, so a photo exported today sorted among the oldest in the folder. The gallery keeps its date; files exported before keep their names.

### Fixed
- **A photo whose export failed is no longer marked as published.** Publishing recorded the gallery in the photo's sidecar and library before exporting it, so a failed export left the photo shown in the gallery with no file in the folder. It is now recorded once its file is written, and stays waiting otherwise. The same holds for downloads that record the photos.
- **Copy path after exporting to a files destination.** The publish dialog showed and copied `undefined` instead of the destination's output folder, because the export did not send the folder back.

## [0.15.5] - 2026-10-04

### Added
- **About is a place.** The About dialog became a place at the foot of the sidebar (`#about`, also behind the logo), with its topics listed under it while one is open: How it works, Your data, No warranty and Licenses.
- **Your data** (`#privacy`) says what stays on your computer and every case in which something leaves it, and when: map tiles from OpenFreeMap while a map is shown, publishing to your destination and checking that it answers, installing helper programs on request, links you open. There is no telemetry and no update check.
- **No warranty** (`#warranty`) says what Unterlumen does to files and why to keep a backup. A first start says it once, at the foot of the sidebar, until Understood; deleting from Marked for deletion now says that Unterlumen keeps no copy.

## [0.15.4] - 2026-10-02

### Added
- **The full view has a ⋯ menu.** What a library's overview does to a selection can now be done to the photo on screen — Add to gallery…, Export…, Rename…, Set location…, Show in Organize — also when it was opened from the Map, Statistics or the Timeline. Show in library opens the library at the photo's folder with the photo selected. A photo in Folders has Export…, Rename…, Set location… and Show in Organize.
- **Licenses and thanks.** About links to a new place (`#licenses`) that lists every project Unterlumen is built on or calls, and the map data it shows, each with its license, its website and — where the project takes support — a link to support it. The license texts of everything built in now travel inside the binary (`/licenses/`) and lie in a `licenses/` folder in every release archive, as their BSD, MIT, ISC and OFL licenses require. A Go test fails when a module is built in without being listed.

### Changed
- **The info panel is open from the start.** On a desk it starts open beside the photos, in Folders, a library, the Timeline and the full view. Closed, it stays closed everywhere for the rest of the session. A phone still opens it with Info.

### Fixed
- **The info panel shows file names and metadata as text.** A file name, path or EXIF value containing markup was inserted into the panel as HTML, so a crafted file name could run a script once the panel showed that photo. All of its rows now escape what they show.
- **Rename and Set location in a library whose folder is not the served folder.** A library sent its photos' paths relative to its own folder, where the server expects them under the folder it serves; in the installed app, which serves `/`, that named files that do not exist. Both now resolve the path first, and say so when a photo lies outside.
- **The map in Set location credits OpenStreetMap.** Its credit line was switched off; OpenStreetMap's license asks for it on every map, as the Map and the info panel already showed it.

## [0.15.3] - 2026-10-02

### Added
- **Colour combinations in Statistics.** Beside Main colours, Colour combinations shows how many photos have the colours of a well-known combination — orange & teal, blue & orange, blue & yellow, violet & yellow, red & green, pink & green, and the triads red, yellow & blue and orange, green & violet — as chords across the hue circle, as thick as their photos are many, with a list of their counts. Your combination counts any two or three colours chosen on a wheel. A photo has a colour when that colour covers at least a tenth of the frame. Both show their photos. `/api/library/colour` carries `hueSets`, and `/api/library/search` takes `hues` (up to three hue sectors). See ADR-0049.
- **The library filter has Colours.** Twelve named colours, up to three, to find photos with, say, orange and teal together, combined with every other filter.
- **One filter for the Map, the Statistics and the Timeline.** The head of each has the same filter: Libraries, Taken (a span of months; not on the Timeline, whose axis is time), Cameras and Lenses. Each is a list with every entry on at first, so nothing is filtered until you narrow it; the lenses offered follow the cameras chosen. The choice is shared by the three places and kept in the browser, and Reset widens it again. On a phone it folds behind a Filter button. Counts, charts, the map, the timeline and the photos of a picked value all count within it. It replaces the Map's own span of months and the Statistics' library select; a library's Statistics button sets the filter to that library. The statistics, colour, 3D-view, timeline, map and search endpoints take `ids`, `month_from`, `month_until`, and repeated `model` and `lens`; `GET /api/library/scope-values` lists the cameras and lenses with their photo counts. See ADR-0050.

### Fixed
- **Photos whose files were deleted no longer read as "still being read".** A full re-index and Remove deleted photos marked photos first and removed them only at the end, so a run that stopped early — the app quit, a restart — left photos marked for good, and Statistics said they were still being read, however often the library was scanned. Both runs now settle the library in one step at the end — photos whose files are gone are removed, photos left marked whose files are there are found again — and a run that stops early leaves the library as it was. Statistics says how many photos were not found and offers Check the folders again, which sorts them out.
- **Far journeys stand out in Space and time.** On the plain log scale of distance a journey of 5,000 km sat barely further out than one of 1,500 km. Beyond 1,000 km the scale now widens twice as fast, so Dubai or the USA lie well outside the journeys within Europe, while the neighbourhood keeps its room.

## [0.15.2] - 2026-10-01

### Changed
- **Posts of a files destination show in Galleries.** A destination that only exports files, such as Instagram, keeps no list of what it published, so a gallery published there disappeared from Galleries and from Add to gallery, and only a photo's info panel still named it. Its posts are now listed from the photos' publication records, which come from the sidecars and so are the same on every installation: titled ones by their title, untitled ones as "Post of" their day, with their photo count. Adding photos to one records them under its title. A post's title, date and files cannot be changed or unpublished from Unterlumen.
- **Slideshow has its own button.** It stands beside the ⋯ menu at the end of the path row, with a play mark, instead of inside the menu; on a phone the play mark alone.

### Fixed
- **The folder dashboard names cameras and lenses plainly.** In a library's info panel a selected folder listed them in quotes (`"iPhone" / (no lens)`); it now shows `iPhone`, and a lens only where there is one. "Shooting Hours" is "Shooting hours".

## [0.15.1] - 2026-10-01

### Changed
- **Titles and fields live in the photo's sidecar.** A field you add in the info panel is written to the XMP sidecar beside the photo, as the title already was, and the library's index copies it from there. A second installation reads it when you open the photo, and in search and filters after its next scan; removing a title or a field travels the same way. When the sidecar cannot be written — a read-only or disconnected share — nothing is saved, the panel says why and shows the old value again. On the first start, fields that only a library's index held are written into the sidecars; a sidecar that already has a different value keeps it. See ADR-0048.
- **New library says what a library does to the folder**: photos stay where they are, are read once, get a small `.xmp` file beside them when titled, given a field or published, Set location and Rename change the files themselves, and removing the library leaves all of it as it is.

### Fixed
- **A library at the top of a folder reached through a symlink is in Folders again.** Started on such a folder (on macOS any folder under `/var` or `/tmp`), the app compared the folder as named with the library's folder as resolved, so a library said "Outside the folder this installation serves" and Folders did not name its library. The served folder is now resolved at start.
- **The installers' last sentence** said to choose a photo folder, which the app no longer asks for; it says to add libraries.

## [0.15.0] - 2026-10-01

### Added
- **Libraries measure what their photos look like.** After each scan, and once at startup for photos indexed before, Unterlumen measures each photo's thumbnail: black and white, toned or colour; the average colour and up to five main colours with their share; brightness, contrast, key and clipping; entropy, sharpness and edge density; and a hash for finding look-alikes. The values are stored beside the index for coming statistics and a search by colour. The work shows in the status line as "Analysing" while it runs. "Analyse photos again" in Edit library → Maintenance measures a library again. See ADR-0044.
- **Statistics has a Colour topic.** It shows four charts. Black and white: the share of black-and-white, toned and colour photos per period. Colour of each period: a strip of swatches, each the average hue of that period's colour photos' main colours, at their most colourful. Main colours: a hue wheel of how much of the photos each hue covers, from red, orange and amber round to purple and pink, with the neutrals in the middle. Warm and cool through the year: the share of warm and of cool photos per month, all years together, each bar in its photos' warm or cool colours. Clicking a swatch, a sector or a bar shows its photos, as in the other topics. Photos not yet analysed are named above the charts.
- **Search filters by what photos look like.** `/api/library/search` takes `mono` (`mono`, `tinted`, `colour`), `hue_bin` (0–11, a main colour covering at least 20 % of the frame), `warmth` (`warm`, `cool`) and `month` (1–12, any year). `GET /api/library/colour` returns the Colour topic's numbers.
- **The filter points to Statistics.** On the desk, a line at the top of the library filter says that Statistics finds photos by more, such as by colour, and leads to the Colour topic.
- **Statistics has a Colour space.** A new topic shows every analysed photo as a point of light at its main colour in three dimensions: lightness up, hue around, chroma outward. Where many photos share a colour, it glows. A trail joins the mean colour of each month's or year's colour photos, and a legend at the foot of the stage says which lights are photos and which are periods. Drag to turn it, scroll or pinch to zoom, or select it and use the arrow keys and + and −. Hovering over a light shows its thumbnail and colour values, and clicking it shows the photo, or a period's colour photos. Full view shows only the cloud and its photos, over the whole window and dark in either theme, until Escape. Where many photos of one colour meet, they glow saturated in that colour rather than burning out to white. The cloud takes the page's full width and follows the sidebar. It is drawn with WebGPU; a browser without it says so. `GET /api/library/colour-space` returns the points, and `/api/library/search` takes `photo_id`. See ADR-0046.
- **Statistics has an Exposure space.** Every photo with focal length, aperture and ISO is a light in three dimensions: focal length across, aperture in depth and ISO up, each in stops. Each light is coloured by its camera, with a legend naming the cameras. How you photograph shows as glowing clusters, and a trail joins each month's or year's median settings. Hovering over a light shows the photo and its settings, and clicking shows it. `GET /api/library/exposure-space` returns the points.
- **Statistics has Daylight.** Every photo by when it was taken and how bright it is: the day of the year around a ring, the hour from midnight in the middle outward, and the photo's brightness up, each in its main colour. A trail goes round the twelve months, and clicking a month shows that month's photos from all years. The points of `/api/library/colour-space` now carry each photo's brightness (`lum`).
- **Statistics has Character.** Every analysed photo by how bright, how contrasty and how colourful it is, in its main colour, so the moods of your pictures show as clusters. A trail joins each period's average. The colour space points carry `contrast` and `colourful`.
- **Statistics has Space and time.** Every photo with a location and a date: where it was taken on the floor, when it was taken upward. The floor is the world seen from the middle of your photos, with distance on a log scale (rings at 10, 100, 1,000 and 10,000 km), so home and faraway journeys fit together, drawn over coastlines and borders. A trail follows the days: it climbs the home column and reaches out on every journey. Clicking a day shows its photos. `GET /api/library/space-time` returns the points; the coastlines are Natural Earth data (public domain), included in the app.
- **The 3D views sit in the topics of their subjects.** Exposure, Time and Colour end with their 3D views (Exposure space; Daylight; Colour space and Character), after their charts, and a new topic, Places, holds Space and time. Each card on the overview shows up to four of its topic's charts small, with their titles. Statistics has six topics in the sidebar instead of ten, and its sub-entries show only while Statistics is open. Addresses of the separate 3D topics lead to their new places.
- **Warm and cool for one year.** A select above "Warm and cool through the year" narrows the chart from all years to one; a bar then shows the photos of that month in that year.

### Changed
- **Libraries are independent folders, and sharing is per library.** The installed app no longer asks for a photo folder. Folders browses the whole disk — a camera card, the NAS — and New library… takes any folder; libraries need no folder in common. Settings shows a shared folder instead: destinations and galleries are shared through it with another installation, and the setup (Settings → Change the shared folder or the data folder) chooses it or stops sharing. Edit library → Share with other installations shares one library: it writes `.unterlumen-library.json` (ID, name, description) into the library's folder, and another installation that adds the folder gets the same library under the same ID and name, with its own index. A library of that folder made before it was shared offers to join it, keeping its index and thumbnails. A rename of a shared library shows on both. The library overview says when a library is shared or its folder is not connected. On the first start after the update, the photo folder is removed from config.json and its `.unterlumen-shared` becomes the shared folder, so nothing has to be set up again. Servers and runs with a folder argument are unchanged. New API: `PUT`/`DELETE /api/library/{id}/share`, `POST /api/library/{id}/join`, `GET /api/library/marker`; `/api/setup` takes `sharedPath` instead of `photosPath` and `share`, and `/api/config` no longer has `needsSetup`. See ADR-0047.
- **The photo column is open when you arrive, on the desk.** On the Map it shows the photos in view, as before, without pressing Photos first. In Statistics it shows every photo of the library or folder chosen until a value is picked, which replaces them. Done or Escape closes it, and it stays closed in that browser until you open it again (on the Map with Photos, in Statistics by picking a value). On a phone it still waits, since it would take half the screen.
- **A selected sub-entry in the sidebar is indented as a whole.** Its highlight starts under its place's name, so a selected topic of Statistics reads as part of Statistics.

### Fixed
- **Statistics and the search are fast on large libraries, and a search no longer blocks the app.** A search by a main colour ran for minutes on 36,000 photos, and because a library has one database connection, everything else waited: the app seemed to hang. The EXIF index is rebuilt without a row id and two indexes cover the photos' dates and folders. On that library, the statistics now take under a second instead of 8–9 s, and searches 0.03–0.4 s. The first start after the update rebuilds each library's index once, which can take a minute or more before the libraries appear. See ADR-0045.
- **Unpublishing a gallery clears it in every library that holds its photos.** A photo is the same photo in every library whose folder contains it, and each library keeps its own record of where it was published. Unpublishing cleared that record only in the first such library, so in another one, such as the library the gallery was published from, the photos still showed the removed gallery and the destination filter still matched them. The photo's sidecar was always cleared.

## [0.14.4] - 2026-09-30

### Added
- **Clicking a value in Statistics shows its photos.** A lens in the treemap, a format, a film simulation, a bar of focal length, aperture or ISO, an hour, a day in the calendar, a camera or frame shape in a given year: the photos it counts appear in a column beside the charts, newest first, and open read-only. The column is the Map's Photos column. Escape or Done closes it. Every clickable mark can also be reached with Tab and picked with Enter.
- **Search filters by folder, hour and frame shape.** `/api/library/search` takes `pathPrefix`, `hour` (0–23) and `aspect` (`1:1`, `4:3`, `3:2`, `16:9+`, `other`), so a click in folder-scoped statistics stays in that folder.

### Changed
- **Statistics is a place, not a dialog.** It sits in the sidebar under Explore (key 9) with a sub-entry per topic: Equipment, Exposure, Time and Frame. Its overview has a card per topic, which is how to reach them with the sidebar collapsed. Each topic and scope has its own address (`#statistics/exposure?library=…`), so back, reload and bookmarks work. A library's Statistics button opens the place for that library and the folder shown; the button in the Libraries overview is gone. The Snapshot and Timeline tabs are gone too: each topic shows how its values are distributed and how they changed.
- **On a phone the sentence under a place's title waits behind an "i".** It took several lines above the photos and the map; tap the "i" beside the title to read it. The Map also folds its period and style behind Options, so the map keeps its height.
- **The info panel closes with a framed Done**, like the photo columns of the Map and Statistics, in Folders, Libraries, the Timeline and the viewer. It replaces a bare ✕.
- **The Timeline has a calendar icon.** Its bars looked like a statistic, which now has a place of its own.
- **Camera usage and aspect ratio are line charts.** Stacked bars and areas hid one camera or frame shape behind another. Now each is a line, with a legend, its name at the end when there are four or fewer, and every value of a period on hover. Years or months without photos stay on the axis, so a three-year gap no longer looks like one.
- **A new app starts where the old one left off.** Started for the first time beside an installation made by an older `-desktop-install` — the app from the .dmg or the Windows setup, say — Unterlumen takes over that installation's photo folder, data folder, shared destinations and port from its launcher instead of opening the setup. Where there is no older installation, the setup opens as before.

### Fixed
- **The info panel in the viewer shows the photo when opened with its button.** Opened with its own button (or on a phone with Info) rather than with `I`, it said "Select an image to view info" until you moved to the next photo. This happened wherever the viewer opens: Folders, Libraries, the Map, the Timeline and now Statistics.
- **ISO over time no longer runs below its axis.** The axis started at ISO 50, so a year whose median was lower (some phones report ISO 20) drew under it. It now starts below the lowest median. Periods without photos are gaps in the ISO, focal length and resolution lines, rather than a curve through years in which nothing was taken.
- **"Other" no longer shows twice in camera usage across libraries.** Each library cut its cameras to five plus "Other" before they were merged, and the merge ranked that "Other" as a camera. The cut now happens once, after merging, so the five cameras are the five most used across all libraries.
- **The setup no longer offers to share from the top of a disk.** With `/` or `C:\` as the photo folder, "Shared" tried to make `.unterlumen-shared` there, which fails on a Mac and would be seen by no other installation anyway. There the setup now says to choose the folder both installations see, such as the NAS folder, as the photo folder; sharing itself refuses a disk root as well.
- **A shared folder kept from an older installation stays shared in the setup.** With `/` as the photo folder, the setup took a `-channels-dir` such as `/Volumes/nas/…/.unterlumen-shared` for this folder's own and showed destinations as not shared; saving would have stopped sharing them.

## [0.14.3] - 2026-09-29

### Added
- **A Portainer template.** Enter `https://huepattl.de/unterlumen/portainer.json` under Settings → App Templates in Portainer, and Unterlumen is one of its App Templates: it asks for the photo folder, the owner of the photos and the port, and deploys `packaging/portainer/compose.yml` from this repository with the libraries in a volume. The NAS page on huepattl.de names it among the Portainer steps.

### Fixed
- **Unterlumen.dmg can be opened after "Open Anyway".** The app bundle started a shell script, which then started the program; macOS checked the program a second time, quarantined as it was, and offered only "Move to Trash". The program is now the app's executable itself: started from the Finder, the Dock or Spotlight it opens its window and finds Homebrew's programs on its own. `-desktop-install` writes the same bundle.

## [0.14.2] - 2026-09-29

### Added
- **Share from the NAS.** In server mode — the container on a NAS — Settings has a Sharing section: "Share with another installation" makes `.unterlumen-shared` in the photo folder with the server's destinations and starts using it at once. An installation on a Mac that then chooses the same photo folder finds it and joins. Where destinations are shared already, the section says through which folder.
- **A page that sets Unterlumen up on a NAS.** huepattl.de/products/unterlumen-nas.html asks which NAS, where the photos are, who owns them and which port, and writes the `compose.yml` and the steps for Synology, QNAP, TrueNAS, Unraid, Portainer or plain Docker, with the steps for a Mac beside it.

### Changed
- **The container keeps its libraries.** The image sets `UNTERLUMEN_LIB_DIR=/data` and declares `/data` a volume, so libraries, thumbnails and generated galleries are no longer lost when the container is replaced. `/data` and `/cache` are writable for any user, so a container run as the owner of the photos (`user:` in compose, as on a Synology) can use named volumes. A setup that sets `UNTERLUMEN_LIB_DIR` itself is unchanged.

## [0.14.1] - 2026-09-29

### Added
- **Download and double-click.** Every release carries `Unterlumen.dmg` — one app for Apple Silicon and Intel Macs, to drag onto Applications — and `Unterlumen-Setup.exe` for Windows, which installs for the current user without administrator rights, with a Start menu entry and an uninstaller. Neither is signed: macOS asks once to "Open Anyway" (System Settings → Privacy & Security), Windows once to "Run anyway" (More info). `-macos-bundle <path>` makes the app bundle; `packaging/` holds the scripts, `.github/workflows/packages.yml` builds both.
- **Install the helper programs from the app.** Settings and the setup page list which of ffmpeg, exiftool and cwebp are missing and offer "Install the missing ones": with Homebrew or winget where they are, otherwise from the makers' downloads into Unterlumen's own tools folder. It runs as a job in the status line and needs no restart. On Linux, which needs root for it, the page shows the command to run instead. Only in the installed app.
- **The system's folder dialog.** In the installed app, wherever Unterlumen asks for a folder — New library…, the setup, Organize's targets, a destination's output folder, the export folder — the Finder's or Explorer's own dialog opens (on Linux zenity or kdialog), with the NAS shares, external disks and favourites it knows. A folder outside the photo folder is not taken: Unterlumen's own folder list opens instead and says why. On a phone, on the NAS and in the container Unterlumen's own folder list stays the one.
- **New library… has a Choose… button** beside the source folder, so the folder is picked rather than typed; the library is named after it when no name is given yet.

## [0.14.0] - 2026-09-29

### Added
- **Install with one line.** `curl -fsSL https://huepattl.de/unterlumen/install | sh` on macOS and Linux, `irm https://huepattl.de/unterlumen/install.ps1 | iex` in Windows PowerShell. The installer downloads the newest release, checks it against the release's checksums, installs ffmpeg, exiftool, cwebp and heif-convert (with Homebrew, apt, dnf, pacman or winget, or from their makers' downloads on a Mac without Homebrew), sets up the app and starts it. Running it again updates Unterlumen. On a Mac nothing needs `xattr` or "Open Anyway" any more. Both scripts are attached to every release.
- **Set up in the app.** The installed app opens on a setup page on its first start: choose the folder that holds your photos, and whether destinations are shared with another installation; the data folder can be changed there too. Saving takes effect at once. Settings shows the photo folder and links to the setup to change it. If the photo folder is missing when the app starts — a NAS that is not connected — the setup opens and says so instead of the app not starting.
- **Two installations find each other through the photo folder.** A `.unterlumen-shared` folder in the photo folder is used for destinations and the album register without `-channels-dir`, on a desk and in a container. The setup offers to join a photo folder that has one — "Another Unterlumen installation works in this folder" — and to start sharing one that does not, which copies this installation's destinations there without overwriting any that are already shared.
- **Each place says what it is.** Under the title of Folders, Organize, Libraries, Map, Timeline, Galleries and Destinations one sentence says what the place is for and what it does to your files — that a library catalogs a folder without moving its photos, that Map and Timeline show only photos in a library, that a gallery is published to a destination. The places it names are links. Empty states say what to do next, with a link where they name a place.
- **How Unterlumen works.** A page at `#guide`, linked from the sentence under every place, from Settings and from About, shows the model in one diagram — your photo folder, Folders, libraries, Map and Timeline, galleries, destinations — and explains each in a paragraph: why there are both Folders and libraries, what a library writes and where, what happens when you publish, what Unterlumen does not do, and which older names the configuration files use. The boxes in the diagram lead to their places. It reads on a phone too.
- **A folder and its library point at each other.** In Folders, a folder a library catalogs says "In library …" beside the path, and the name opens the library. A folder in several libraries names all of them; it used to show one, whichever came first. `GET /api/library/detect` answers `{"libraries": [{id, name}, …]}`. A library names its folder with Open in Folders beside the path, or says that its folder lies outside the photo folder. A gallery's detail names its destination and its kind, and the name opens it.

### Changed
- **`-desktop-install` asks nothing.** The photo folder, data folder, destinations folder and port are kept in `config.json` in the user's configuration folder instead of in the launcher, which now passes only `-desktop`. Installing over an older version copies its launcher's settings, including a `-channels-dir`, into `config.json` first. `config.json` is read only when Unterlumen is started without a folder and without `UNTERLUMEN_ROOT_PATH`; command-line runs and the container are unchanged.

### Fixed
- **Paths in running text are set in the data typeface again.** A library's folder in the folder picker, the paths in Organize and the file names on "How Unterlumen works" were marked as data but had no style behind the mark, so they showed in the UI typeface.
- **Opening photos no longer stalls a small server.** On a Raspberry Pi NAS the viewer converted each HEIF it had not seen before at full size — about 640 MB and five seconds each — and also for the next two photos ahead, two at a time, until the machine was swapping and even the Map and Timeline stopped loading thumbnails for minutes. Now a library photo opens at once on its stored preview and the full-size photo replaces it when it is ready; moving on cancels it. The photos ahead are fetched only when the server has them ready and are never converted for a photo you may skip. Full-size HEIF conversions run one at a time. Crop waits for the full-size photo.
- **The Galleries empty state used the old word.** It told you to choose "Add to channel…"; the action is called Add to gallery….
- **A photo in two libraries is one point on the map.** The Map drew it twice at the same spot, so its group never split and clicking it opened the viewer on the same photo twice ("1 / 2"). Photos are now told apart by their content, as on the Timeline.

## [0.13.0] - 2026-09-27

### Added
- **Timeline.** A new place, Timeline, under Explore below Map (key 8, `#timeline`, and a tab on a phone), puts every dated photo of every library on one time axis, each photo once even when it sits in several libraries. On a desk the photos run from oldest on the left to newest on the right, in two to four rows (⋯ menu), over a graph of when they were taken with years and months beneath it. A frame on the graph marks what the photos above show: drag it or click the graph to go somewhere, scroll the photos and it follows. The overview above the graph limits both to a span of months, and Show all undoes it. A click selects a photo and the info panel (I) shows it; a double click or Enter opens it read-only. On a phone the newest come first, with a scrubber down the right edge that shows the month under your finger. Only the photos near the screen are loaded, so a long timeline stays light. Photos without a date taken are not shown; the head says how many.
- **A map of your photos.** A new place, Map, under Explore in the sidebar (key 7, `#map`, and a tab on a phone), shows every photo with a location from every library. Photos close together form a group: a round thumbnail of the newest one and how many there are. Zooming in splits the groups; clicking a group zooms in until it does, and a group whose photos share one spot opens in the viewer, as does a single photo. The viewer opens read-only there. A slider narrows the map to the months the photos were taken in. The Photos button opens a column with the photos in the part of the map on screen, newest first; it follows the map as you move and zoom, opens a photo in the viewer, and closes again with Done or Escape. The tiles are grey and follow the light or dark theme; a Style switch in the head shows the map in colour, and the choice is remembered.

- **Download the original from the viewer.** A button beside full screen saves the photo as the file it is, under its own name — a HEIF comes as HEIF, not as the JPEG the viewer shows. It is there wherever the viewer opens: Folders, a library, filter results, the map, and on a phone. Both image routes answer `?download=1` with the unchanged file as an attachment.
- **Download a selection.** The selection bar in Folders, Organize and the libraries has Download: one photo comes as its file, several as a ZIP of the originals named after the folder (`Travel.zip`), packed without converting or recompressing anything and shown in the status line while it is packed. Two files with the same name from different folders get "(2)" in the ZIP. A selected folder comes with everything in it, subfolders included, in its folders inside the ZIP (`2024.zip`). A ZIP that would be empty is reported as an error instead of being downloaded.

### Changed
- **Folders are tiles in Folders and Organize too.** The row of folder chips above the photos is a row of tiles, the same tile a library draws: the folder sign on a quiet surface where a library shows four photos, and the name below. Two to a row on a phone.
- **Range sliders take the keyboard and a finger.** The two-handle sliders of the library filter could only be dragged with a mouse. Each handle is now a slider for screen readers, moves with the arrow, Page and Home/End keys, and follows a finger; the handle being moved turns orange.

### Fixed
- **Export and Download from filter results on a server.** In server mode (Docker, `UNTERLUMEN_ROOT_PATH`) a ZIP of filter results came out empty: the results carry absolute paths, which the server refuses. Library photos now go to the server by library and photo ID, and it finds them in the index. The export dialog's size estimates for them work there too; they showed a dash before.
- **A library's source folder can no longer point outside the root on a server.** The export took the source folder the page sent as the folder to read from; in server mode it now has to lie inside the browse root.
- **The selection bar knows folders.** In Folders a selected folder showed no bar; in Organize and a library the bar showed actions that silently did nothing with only folders selected. The bar now appears for folders everywhere, Download and Show in Organize take them, and the actions that work on photos only are disabled with the reason on them. Going into a folder with a double click no longer leaves its selection behind.
- **Text in the viewer's dark bar and info panel is readable in the light theme.** The word for a switch's current state (Film strip, the info map's 2D/3D), "All metadata" and the hover state of the panel's headings were drawn in the page's dark text colour on the viewer's dark background, so "On" all but vanished and the dim "Off" looked like the state. They take the viewer's light text now.

## [0.12.2] - 2026-09-27

### Fixed
- **A Files destination can take photos again.** "Add to gallery" listed only share-link and website destinations, so a Files destination such as an Instagram folder could not be chosen, neither under "New gallery…" nor with its pending batches. It is back; the search engine switch is left out for it, since nothing of it is online, and its batch reads "Not exported yet" instead of "Not online yet".
- **Folder tiles in Safari.** The four photos of a library folder's tile ran out of the tile and over its name and counts. Each photo cell is now square by itself.

## [0.12.1] - 2026-09-27

### Added
- **A ⋯ menu for what need not be on screen.** At the end of the path row of Folders, a library and Organize. It holds the Names and Details switches (still with their "Shown"/"Hidden" labels), the slideshow and, on a desk, Make library…, Scan for new photos and Clear cache, which says what it would clear. The toolbar keeps the layout and the sort order. On a phone the toolbar row is gone entirely, the switches and the slideshow are in the menu, and a library's Statistics moves there too. A switch flips in place and leaves the menu open; the arrow keys move through it and Escape closes it.
- **Full screen for photos.** A slideshow starts in the browser's own full screen, without address bar or system bars, and Close leaves it. The viewer has a full screen button beside the counter. Each leaves only the full screen it entered. Browsers that offer no full screen for a page (Safari on an iPhone) show no button and start the slideshow in the window as before.
- **Unterlumen on the home screen.** A web app manifest and app icons: added to a phone's home screen, Unterlumen opens as an app, without the browser's address bar. The browser bar takes the theme's background colour.

### Changed
- **A denser phone layout.** Two photos and two folder tiles share a row on a phone instead of one each, every place keeps a thin 8px margin, and the tab bar sits on the bottom edge: Firefox on Android reported a safe-area inset for its gesture bar that the app added under the tab bar as an empty band, and the app no longer uses that inset. The layout follows the height actually visible (`100dvh`).
- **With a mouse, a click selects a folder.** The info panel then shows what the folder holds; a double click or Enter goes in. On a touch screen a tap still goes straight in.

### Fixed
- **The slideshow on a phone.** It lay under the tab bar, which covered its controls, and the controls ran off both edges of the screen. It now covers the tab bar, and the controls close up to fit, 44px high.
- **Enter and Space press a focused button in a place.** The Home, Up and ⋯ buttons could not be pressed from the keyboard: the grid took Enter to open the focused photo.

## [0.12.0] - 2026-09-27

### Added
- **A status line for long work.** Library scans, ZIP exports, publishing, site, gallery and album-list rebuilds, gallery renames and unpublishing, and deploys appear at the foot of the sidebar with a bar and "x of y photos" where the total is known. They stay in view when you move to another place, link to the place they belong to, and a failure stays until it is clicked. A library scan that starts in the background after a move is now visible too. The collapsed sidebar shows a ring for each running job and a disc for each failed one. New endpoint: `GET /api/jobs/stream` (SSE). See [ADR-0036](doc/architecture/adr/0036-activity-and-progress.md).
- **Feedback where there was none.**
  - A slow photo in the viewer says "Preparing the photo…", and one that cannot be shown says so.
  - Scrolling to the end of filter results before the next page arrives shows "Reading more photos…".
  - Collecting the photos of selected folders for a slideshow or a gallery says so when it is slow.
  - Organize says when it creates a folder or moves photos back.
- **Library folders show what they hold.** In a library, each subfolder is a tile with a 2×2 mosaic of its four newest photos, its name and "N photos · years". A folder that holds only more folders shows the photos further down. The names appear at once and the photos fill in behind them. New endpoint: `GET /api/library/{id}/folder-previews`. The Folders place keeps its chips.
- **Show photos from a gallery or a destination.** A published gallery's detail and a destination's detail have a "Show photos" link. It opens Libraries across every library with the filter already set: "Gallery: <title>" or "Destination: <slug>". A gallery is found by its membership, not its title, so a renamed gallery still finds its photos. New search parameter: `album=<destination>:<postID>` on `GET /api/library/search`.

### Changed
- **Settings has a way back.** A Done button in its head, and Escape, return to the place you opened Settings from — before, you had to find it again in the sidebar.
- **Go 1.27 and current dependencies.** Unterlumen builds with Go 1.27 (1.25 no longer gets security fixes), which needs macOS 13 Ventura or later. SQLite driver 1.59 (faster on Linux), goldmark 1.8.6 (a link no longer swallows a closing parenthesis), golang.org/x/image 0.46. govulncheck finds no known vulnerabilities.
- **The Docker image runs on Debian 13 (trixie).** It brings ffmpeg 7.1 and libheif's HEVC decoder as its own package, which HEIC decoding needs from this release on.
- **MapLibre 6 for location maps.** The map library moves from 5.24 to 6.11 and is loaded as an ES module; it still comes from the app itself, not from a CDN (ADR-0038).
- **A photo's gallery entry leads to the gallery.** In a library photo's info panel, a published gallery's title now opens its page under Galleries. The × next to it is gone: for a share-link gallery it only made the library forget (the photo stayed in the gallery and came back with the next scan), and for a website it took the photo off every album without asking. Pending entries keep their ×.
- **One way to show that something is happening.** Two spinners, two progress bars, a toast and eight "Loading…" styles are replaced by one line:
  - a sentence while busy, followed after 3 seconds by the elapsed time;
  - a bar with "412 of 1 280 photos" and the current file when the total is known;
  - a sentence that says how it ended, with the failures listed.

  Nothing shows for the first 400 ms, so quick answers no longer flicker. No indicator spins. Buttons that start work say what they are doing ("Saving…") and cannot be pressed twice. Filter results that a new filter is replacing stay in view and fade only when the answer is slow. Loading copy says what is read ("Counting the photos…", "Reading the galleries…").
- **Folder tools report in the status line.** Scanning, re-indexing and rebuilding previews from a folder's tools used a hint that disappeared after 3 seconds while the work went on.
- **A dropped filter chip disappears at once.** It used to stay until the new search came back from the server. The chips and the count now follow the filter immediately, and only the photos wait. A slower, older answer can no longer overwrite a newer filter. The filter's destination and gallery criteria use the app's vocabulary ("Destination", "Gallery title") instead of "Channel" and "Album".
- **One filter in the Libraries overview and in a library.** The overview had a "Search…" button that replaced the list of libraries with results as soon as it was clicked. A library had a "Filter" column that changed nothing until a criterion was set. Both were the same panel over the same endpoint, but they looked and closed differently. The overview now has the same filter as a library:
  - The same panel button sits at the left end of the head, with the number of active criteria.
  - It opens the same column. The list stays until a criterion is set.
  - *Done* closes the column and keeps the results.
  - The × on the results drops the criteria and brings the list back.

  Only the starting scope differs: all libraries in the overview, the open library inside one. The panel's library select changes it in both places. The buttons in the overview's head now share one height. The filter column follows the same rules as the rest of the app:
  - "Reset filters" is a framed button.
  - Selects, date fields and the "More filters" field have the small control height (30 px), control borders and the app's focus ring.
  - Field labels are in sentence case in the interface voice instead of small caps.
  - Ranges are shown as data in mono ("f/1.4 – f/18.0", "4 mm – 300 mm").
  - The date field's calendar icon is visible in the light theme again. It had been fixed to the dark colour scheme. On the server, both photo lists read their filter through one parser, so `GET /api/library/{id}/photos` now understands the same meta, album, format and destination filters as `GET /api/library/search`. See [ADR-0033](doc/architecture/adr/0033-dialogs-and-places.md).

- **No more small caps.** Rams-design allows uppercase labels, but it never requires them, so they are gone everywhere:
  - form labels, section titles in the info panel, export, statistics and galleries;
  - table headers, the sidebar's section names and the states of every switch.

  Everything is in sentence case, and hierarchy comes from size, weight and colour. A switch now reads "Details · Shown · Hidden" and defaults to "On"/"Off" instead of "ON"/"OFF". See [ADR-0030](doc/architecture/adr/0030-rams-design-tokens.md).

### Fixed
- **Batch rename no longer invents progress.** It counted "N of M files" from a timer while the server reported nothing; it now says how many files it is renaming.
- **A failed library scan no longer reads "Done — 0 photos".** The error arrives with the end of the scan and is now shown as the reason it stopped.
- **Creating a library whose first index fails no longer invites a second one.** The dialog keeps the reason and offers to open the library that was created.
- **Saving or deleting a destination, deleting a library and clearing the cache can no longer be sent twice.**
- **A failed filter search says so** instead of leaving the old results as if they matched.
- **The folder view no longer shows "0 images" while it is still reading**, and "1 image" is singular.
- **Organize's source pane touched the sidebar.** It had no side margin, unlike Folders and a library.
- **The browser's blue focus ring.** Everything without a focus ring of its own now gets the accent ring, the sidebar entries among them.
- **An ISO chip that could not be dropped.** A log-scale slider that nobody had touched counted as narrowed: its right end came out as 51199.99999999997 instead of 51200. The filter showed "ISO 16 – 51200" as active, and its × brought it straight back. Every result also silently left out photos taken at the highest ISO in the library. The ends of every slider are now exactly the range's own bounds.
- **Closed filter results came back.** 300 ms after the × on the filter results, every photo appeared again as results. Resetting the "More filters" field had scheduled one last query, and nothing cancelled it.
- **Keys went to hidden results in the Libraries overview.** After the filter's results were closed, arrow keys, `i` and the selection still acted on the hidden results pane instead of the list.
- **Taking a photo off a website could leave a stale site index without a word.** If the site's index page could not be written, removing the photo still reported success. The removal now fails with the reason.
- **Photos without a date turned up where a date was asked for.** A filter by end date ("taken until") also listed every undated photo, the statistics calendar counted them on a day without a name, and a folder holding one showed an empty start date. They were stored with an empty date instead of none; libraries convert when they are next opened.
- **A quick library job could end without its last word.** When a job ran faster than its progress reached the page — regenerating previews that already exist, for instance — the final "finished" message could be dropped along with the progress in between, and the job looked cut short. Progress in between may still be skipped; the end now always arrives.

## [0.11.0] - 2026-09-26

### Added
- **Rebuild album list** — Destinations → Advanced has a "Rebuild album list" button for website destinations. It restores albums that are missing from the shared album register from what the photos' own XMP sidecars record, leaves albums that are already listed as they are, and reports what it added and what it could not restore. To make that possible a site album's address (`ul:Slug`) and its Unlisted flag are now written into each photo's sidecar when it is published; an address is never derived, so albums published before this change are listed with the reason instead of being restored under a new URL. For albums that are already in the list the rebuild also writes their membership and address into their photos' sidecars where those are missing (a sidecar often names only older, replaced albums), so those albums can be restored from the photos too. Publications the list does not know and that carry no address — in practice deleted or replaced albums — are reported as one collapsed line and left alone. New endpoint: `POST /api/channels/{slug}/rebuild-album-list`. Deleting a website album now takes it out of its photos' sidecars and leaves a tombstone in the shared register, so a rebuild cannot bring it back; taking a photo off a site clears its sidecar entry too. See [ADR-0035](doc/architecture/adr/0035-shared-album-register.md).
- **Published Galleries overview** — a new "Published" tab lists every published gallery across every channel (both single-gallery and multi-album site exports) in one table: title, channel, publish date, photo count, and Unlisted status. For channels with a resolvable public URL (an explicit Site URL, or a best-effort guess from the rsync deploy host), a live reachability check runs automatically when the tab opens and each row's status updates independently as its check completes — useful for noticing a previously-deployed site has since gone dark (DNS change, deleted remote directory, expired certificate) without opening every channel's Albums popup individually. New endpoints: `GET /api/channels/galleries` (aggregate listing) and `POST /api/channels/galleries/reachability` (bounded-concurrency SSE reachability sweep). See [ADR-0024](doc/architecture/adr/0024-published-galleries-overview.md).
- **Edit and delete published galleries** — each row in the Published tab now has Edit (rename the title, regenerating its page and the site index/sitemap where applicable — the slug/URL never changes) and Delete (removes the local statefile entry and output folder, with an opt-in "also delete on the remote over SSH" option for rsync channels, scoped to exactly the one album's remote subfolder). The channels list also gained a "Visit site" link and a "Published" link that jumps to the overview pre-filtered to that channel. New endpoints: `PATCH`/`DELETE /api/channels/{slug}/galleries/{postID}`. See [ADR-0025](doc/architecture/adr/0025-gallery-edit-and-remote-delete.md).
- **Publish dialog** — the Published tab's Status column now reflects a channel's collect/publish lifecycle (Draft with a pending-photo count, Generated, or a Live/Unreachable reachability result layered on top), and each row gets a Publish button that opens a new dialog: review the pending photos (with the option to drop one before publishing) and set the published/updated date, Generate (export + build), review the generated artifact (copy its path, reveal it in Finder/Explorer, open it in a browser), then Deploy for rsync-handler channels. Deleting a draft-only row now removes the pending draft instead of trying to delete a gallery that was never generated.
- **Unlisted galleries** (documenting an existing, previously unreleased-noted feature) — site-export albums can be marked Unlisted at creation: the album gets a slug with a random, unguessable token appended, is excluded from the site's own index page and sitemap, and is served with a `<meta name="robots" content="noindex, nofollow">` tag. Privacy relies on the unguessable URL plus noindex, not on `robots.txt`, which is deliberately left permissive (`Allow: /`) for the site's listed albums — see the "Unlisted galleries" feature doc for the full rationale.

- **Many galleries per single-gallery channel** — a `galleryExport` channel now works as one host holding many unrelated albums, instead of effectively one gallery per channel. Each album keeps its own unguessable 24-hex URL, its own pending draft, its own Published-tab row, and its own per-photo tagging. Albums get an **Unlisted** checkbox of their own (on by default for this channel type), which adds a `noindex, nofollow` tag and — unlike site albums, whose slug encodes the flag — can still be toggled after publish from the Published tab's Edit dialog, since the folder name is the random album id either way. No `robots.txt` is written for these channels, because several may share one remote path. See [ADR-0027](doc/architecture/adr/0027-per-album-publication-meta-keys.md).
- **Base URL for single-gallery channels** — the public address was previously only configurable for multi-album site channels, so gallery rows fell back to a guess from the rsync host (or showed "No URL configured"). Draft rows now also show the address the gallery is headed for instead of "No URL configured".

### Changed
- **Unpublish says it is working** — after confirming, nothing showed that anything was happening, so the button could be clicked again. The confirmation now shows a status line ("Unpublishing…", "Unpublishing and deleting on the remote host…", "Discarding the draft…") like a library scan does, and locks its buttons and the remote checkbox until the request has finished; an error unlocks them again.
- **Unpublishing a gallery takes it out of its photos** — Unpublish removed the built gallery but left each photo's XMP sidecar and the library's `built:` keys saying it was published, so the Info panel kept showing a gallery that no longer existed and the channel filter still matched. Unpublishing (and deleting a website album) now removes that gallery's record from the sidecars of the photos this installation can reach and its keys from the library; the destination's marker goes with a photo's last gallery, and another gallery or destination of the same photo is left alone. Photos that are not in a scanned library here or not mounted are counted in the response (`sidecarsNotCleared`) and left as they are.
- **A destination's output folder is kept per installation** — it was saved in the shared `channels.json`, where it named a folder that only exists on one machine (`Users/…` on the Mac is `/photos/Users/…` in the NAS container). It now lives in `output-paths.json` under each installation's own `-lib-dir`; `channels.json` no longer gets one. Nothing is rewritten on upgrade: a value already in the shared file is used only on the installation where that folder exists, and saving a destination never removes it for the other. See [ADR-0035](doc/architecture/adr/0035-shared-album-register.md).
- **The filter is a panel you open and close** — the Filter button sat in the top-right corner of a library while the panel it opened appeared at the bottom-left, a screen and a half away; a rail on the panel's own edge fixed the distance but then claimed a column of its own, which a phone cannot spare. The filter is now what the sidebar is: a column with a panel button directly above it, at the left end of the library's head, carrying the same glyph as the sidebar's collapse button and the number of active criteria. Open, it takes its width from the photos rather than lying over them, so nothing is hidden behind it and the thumbnails beside it answer for every criterion as it is set. On a phone, where there is no width to share, it covers the library for as long as it is open and gives the screen back on *Done*. *Done* means "finished setting the filter", not "drop it" — the results stay and the panel gets out of their way; the × on the results is what goes back to the library. **Active filters are chips** at the top of the panel — `Shutter speed 1/500 – 1/60`, `Camera: X-T50`, `Taken 2024-01-01 – today` — each dropping exactly the criterion it names. In the Libraries list the same panel keeps a button in the head, because there it does something else: it replaces the list with results from every library, which is a view switch rather than a filter beside what it filters — and it says so now ("Search…" instead of "Filter"). See [ADR-0033](doc/architecture/adr/0033-dialogs-and-places.md).
- **A library's head fits on a phone** — the library name was clipped to two characters between the back button and two desktop-width actions. "Edit library…" and the source path are hidden below 700 px (editing a library is settings work, and the same dialog is one tap away from the Libraries list), leaving *‹ Libraries · name · Filter · Statistics* on one row.
- **The switches say what they are without reading as a sentence** — "NAMES SHOWN … HIDDEN" ran the control's name and its current state together, and the name (11 px) and the states (10 px) sat on two different baselines. The name is now in the interface voice (13 px, medium) and the two states in the data voice (11 px, small caps) with a clear gap between them, so the pair reads as a label and its state rather than as a phrase; everything sits on one baseline. The state that is true is the strong one — the green track already says "on", so the word does not repeat it. Same shape in the statistics, where "Include untagged ON/OFF" becomes "Untagged photos · Counted / Left out".
- **Every dialog is the same dialog now** — twelve of them existed in three different builds with three keyboard behaviours, which is why CLAUDE.md had to warn which one to copy. One component (`dialog.js`) owns the frame and the behaviour: Escape and a click on the scrim cancel, the focus moves into the dialog and returns to the button that opened it when it closes, at most one orange action and it comes last, and a sentence can sit in the footer (what is selected, where it goes, what failed). The closing cross is gone everywhere — Cancel already did that job. On a phone every dialog is now a sheet at the bottom edge, which only the statistics did before. Which of the two a thing should be — dialog or place — is written down in [ADR-0033](doc/architecture/adr/0033-dialogs-and-places.md), together with the verdict for each of today's dialogs.
- **Colour in charts has a rule** — the statistics drew with fixed hex values that ignored dark mode. Charts now have their own ramp (`--chart-1 … --chart-8` categorical in fixed order, `--chart-seq-1 … 5` for magnitude), designed for each theme and validated against colour-blindness and contrast; the interface's signal colours stay with the interface and appear in a chart only with their own meaning. Film simulations keep a recognisable, muted colour of their own, because "Velvia is punchy, Acros is grey" is the information — a recorded exception, legal because the name is always beside the bar. The folder info panel's size map and bars, the batch-rename token chips and the timeline's cameras and aspect ratios follow the same ramp. See [ADR-0034](doc/architecture/adr/0034-colour-in-charts.md).
- **Orange means one thing again** — it had spread into places that have nothing to do with the primary action: error messages in five dialogs, progress bars and spinners, active tabs, checked boxes and radios, hover states, the "new photos" dot, a drag target, the viewer's active tool, a glow around the autocomplete panel. Errors are now the warning red, progress and spinners the time yellow, "new" the confirm green, selection and hover the foreground colour. Orange is left in four places: the one primary action, the focus ring, a value you are adjusting right now, and nothing else.
- **The folder dialog can look in your libraries** — every place that asks for a folder (Organize's targets, a destination's output folder, an export folder) uses the same dialog, and it now has two sources: *Filesystem* and *Libraries*. Picking a library lands in its folder, so a target six levels down `/Volumes/nas/Timo/Bilder/Fotos` is one click instead of six. The dialog also says what it is for ("Folder to add as a target", "Output folder"), its path is a row of buttons you can jump back through instead of a line of text plus a ".." row, Enter takes the folder the footer names, and the close cross is gone — Cancel already did that job. A library the server cannot reach is listed with the reason instead of failing when clicked. The dialog also has a **Home** button, which goes where the Home button in Folders goes: the folder the server was started with (the configured photo folder on a server, your home directory otherwise).
- **Libraries have a Home button too** — it was hidden there because "home" meant the filesystem's home, which a library has nothing to do with. Home now means the top of wherever you are: the start folder while browsing, the library's own root inside a library. The button also carries a name for screen readers, which an icon-only button needs.
- **Organize is one source folder and a list of targets** — the dual pane treated source and destination as equals, so the Folders toolbar appeared twice on one screen and the photos ended up in two narrow columns. The folder you are sorting is now shown at Folders size, and the targets are a narrow list on the right with a number key each: select photos, press the key. ⌥ copies instead of moving, `Enter` uses the current target (the one orange element on the screen), and `U` takes the last move back. The number keys only aim at a target while something is selected — with nothing selected they still switch places, as they do everywhere else — moves still run immediately, as they always did, with the undo beside the result instead of a question in front of it. Targets are remembered between sessions and say so when a folder is not there any more; "Add target…" and "New target…" pick or create one. "Mark for deletion" is a target like the others and takes folders too, which moves folder deletion out of a browser-style question into the waste bin, where the count and the two-step confirmation already live. The old screen, `commander.js`, and `Tab`/`F5`/`F6` are gone with it; the place is called `organize` everywhere (`#mode-organize`, shortcut `3` as before). The three designs this was chosen from are in a clickdummy; see [ADR-0032](doc/architecture/adr/0032-organize-one-source-many-targets.md), which supersedes ADR-0005.
- **The View and Tools dropdowns are gone** — what was in them now says what it does, where it does it. The layout is a visible segment group (Justified · Grid · List), sorting is a select beside it, and Slideshow is a plain button. What acted on a selection had already moved to the selection bar; what acts on the folder or the library — "Make library…", "Clear cache", "Scan for new photos" and the library maintenance group — are buttons in the page head that name their target ("Clear cache · 3 files"). Every entry and where it went is written down in the redesign's gaps document.
- **Folders says what you are looking at** — the folder's name as a heading with `N photos · N folders · size` beside it, and subfolders as a row of buttons above the photos instead of large empty tiles mixed into the grid. The list view keeps folders as rows, where a row per folder is the right shape.
- **Libraries is a list of libraries, not a wall of buttons** — the whole row opens a library, so five orange "Open" buttons became none; the row carries the name, the photo count, the path and a thumbnail strip, with "Scan for new photos" and the date it was last indexed on the right. Sorting is a select (Recently added · Name · Custom order) instead of a two-state toggle, and "New library…" is a plain button in the head. Editing and deleting a library moved into the library itself, behind "Edit library…", where deleting confirms in place and says what it removes and what it does not.
- **Marked for deletion explains itself** — "These photos are hidden from Folders and libraries. Nothing is removed from disk until you delete them here." Restore all and "Delete N permanently…" sit in the head, the delete confirms in place naming the count, and an empty waste bin says how photos get there. Files that could not be deleted are listed on the screen instead of in an alert box.
- **Organize shows where you are** — each pane's header carries its path and "N of M selected", the active pane's header is filled rather than outlined in orange, and Copy and Move are labelled buttons with their key hints (F5 / F6) beside "New folder" and "Rename…". Creating a folder and confirming a folder deletion happen in a line under the buttons, not in browser dialogs.
- **Orange means "do this", everywhere** — the redesign's one-accent rule was still broken in the places you look at most: breadcrumbs painted their separators and the current folder orange, a selected or focused photo got an orange ring and an orange wash, list rows an orange tint, and Organize drew a large orange arrow behind its Copy and Move buttons. Paths, focus and selection are structure, so they are drawn in the foreground colour and surface steps now, and the arrow is gone — the buttons say the direction themselves and flip (`Copy →` / `← Copy`) with the active pane.
- **Organize shows two folders, not two toolbars** — the panes are browse panes and carried the whole Folders toolbar twice, Slideshow, "Make library…" and "Clear cache" included. Those act on a folder and stay in Folders; Organize keeps the view controls and the four buttons that move files. "Jump to library…" is a select — a library is a place to navigate to, not an action — and it says which libraries lie outside the server root instead of silently offering them.
- **Library maintenance lives in "Edit library…"** — "Rebuild metadata & previews", "Generate missing previews", "Rebuild all previews" and "Remove deleted photos" were behind a chevron on the Libraries row and again in the library's page head. They are rare and they act on one library, so they are five plain buttons in its Edit dialog, which reports progress while they run. The row keeps "Scan for new photos" with the date it was last indexed, and the library's own head keeps it too, because there it scans the folders you have open. With that, the last custom dropdown menu is gone and `dropdown.js` with it.
- **The Libraries list looks like a list** — one hairline between rows instead of a card with a border and its own background.
- **Settings is a place** — in the sidebar rather than a dropdown in a corner: theme as a segment group, thumbnail quality and interface as switches, the cache with its size and path, and the helper programs by name with what each one is for.
- **No browser dialogs left** — the last `alert()`, `confirm()` and `prompt()` calls in the frontend are gone; questions are asked and answers are given on the screen that raised them. "Rename…" always opens the batch dialog with its preview, in Organize too.
- **"Remove location" is reachable again** — phase 5 moved the selection actions into the bar and left the Geolocation section's "Remove" behind. Setting and removing a location now share one dialog, with removal as a destructive secondary action that confirms in place. (Regression introduced in this release, never shipped.)
- **On a phone, Unterlumen is for looking** — below 700 px the sidebar becomes a tab bar with the three places a phone is good for (Libraries, Folders, Galleries), pointing at the same addresses. The photo viewer fills the screen, a swipe moves to the next photo, and Info opens a sheet from the bottom with the same metadata as on the desktop. Statistics fill the screen instead of sitting in a dialog. Everything that changes files or settings — the selection bar, the Tools menu, the slideshow, crop and delete in the viewer, publishing, Organize, Marked for deletion, Destinations — is not shown, and a place that exists only on the desktop says so and offers the way back rather than presenting a screen whose every control is hidden.
- **Thumbnail chips are all the same chip now** — the badges on a thumbnail kept a colour per file format and per film simulation, up to eight decorative colours sitting on top of the photograph. Every value is still shown, in the same order — GPS, format, film simulation, aspect ratio — but as one dark chip with mono text, and the info panel's Format and Film Simulation entries match. Colour in this interface means something ([ADR-0030](doc/architecture/adr/0030-rams-design-tokens.md)); it is not spent on labels.
- **"Show names" and "Show details" moved out of the View menu into the toolbar**, as switches with all three labels (ADR-0019) — they are things you flip while looking at photos, not settings you go looking for.
- **The info panel reads in the order you look at a photo**: a short list first (name, when it was taken, camera, lens, exposure, size, file, format), then where it was taken with the map right there, then "All metadata" folded away and grouped by Camera, Exposure, Fujifilm, File and XMP. Whether that fold is open is remembered. Nothing was dropped — the long tail of tags is one click away instead of five sections of scrolling. The panel's "Publications" section is now called Galleries, matching the rest of the vocabulary.
- **The focus ring on a thumbnail stopped blinking** — it pulsed forever, which is hard to look past while judging a photo and is exactly the perpetual animation the design rules exclude. It is a steady ring now, brighter when focused than on hover.
- **Destinations are a place, with a form that asks for the type first** — channel settings used to be a modal reachable only from an opened library, showing every field for every kind of channel: slug, website settings, handler key/values and accounts all at once. Destinations now sit in the sidebar under Publish (`#destinations`, shortcut 6) as a list of name, type, address, upload, image settings and gallery count. Opening one asks first what kind it is — Share links, Website or Files — and then shows only the sections that type needs: a files destination has no upload or website settings, a website has no "where do the files go" question. The slug is derived from the name and shown as the folder name rather than typed, since changing it would move published output and break links already shared; upload has its own section with "Test connection"; accounts, custom handler settings, the SSH port, "Show output in Finder" and deleting the destination live under Advanced. The library's "Channels ›" button is gone with the modal.
- **One selection bar instead of scattered buttons** — actions on a selection were spread over a Tools dropdown, header buttons and keyboard shortcuts, several of them permanently greyed out with no reason given. Selecting photos now raises one bar at the bottom of the screen: Add to gallery… (the only orange action, and only where there is a library to collect from), Export…, Rename…, Set location…, Show in Organize, Mark for deletion, and Clear selection. The Tools menu keeps only what acts on the folder or the library — Make library, the library scan tools, Clear cache — and the status bar's own "Deselect" button is gone, since clearing the selection now lives with the other selection actions. "Rename…" always opens the batch dialog with its preview, so renaming one photo no longer drops into a browser `prompt()`.
- **"Add to gallery…" asks for a gallery, not a channel** — the old dialog asked first for a channel and then for "Add to", which is the part you rarely think about. It is now a searchable list of your galleries showing each one's destination, state and photo count, plus one "New gallery…" entry that asks for a title, a destination and whether search engines may index it (hidden by default for share links). After collecting, the message says what was added, where, and that nothing is online until you publish it.
- **Publish is one action** — Generate, Deploy and the link check were three words and three button presses for one intent. One press now exports the photos, builds the pages, uploads them where an upload is configured, and checks the link, with a step list that says what is happening and counts photos as they go (`12 of 48`) instead of a spinner. Errors appear in the sheet, saying what happened, why, and what to do next — no more `alert()`. If the upload fails the build is kept, the gallery reads "Built, not uploaded", and the retry only uploads. "Preview locally" is offered afterwards and never required. Reviewing the collected photos moved to the gallery's own view, where it belongs.
- **Galleries know whether they were uploaded** — `generatedAt` and `deployedAt` are recorded per gallery in `gallery.json` / `site.json`, so "Built, not uploaded" is a real state rather than a guess, and a destination without an upload configured says "Exported to folder" instead of claiming anything about being online. Galleries published before this change carry neither timestamp; that is read as "not recorded", never as "never uploaded", so they keep showing as Online.
- **The Published tab is now Galleries** — it is a place for galleries, not a claim that everything in it is published, so it no longer mixes drafts into a list called "Published". Rows are grouped by destination (the UI name for a channel — see [ADR-0029](doc/architecture/adr/0029-destinations-galleries-one-publish-action.md)), each group naming the destination's type and address. **States are adjectives now** — Not online yet · Changes not online · Online · Built, no address configured — and **an action only appears when there is something to do**: "Publish", "Publish 3 changes", "Check again". A gallery that is online with nothing pending shows no button at all, where "Publish" used to sit on every row. Reachability is shown as what it is — a check result next to the state, with the time it was made — instead of replacing the state, and it now runs once when the screen opens (and after a publish) rather than on every visit.
- **A gallery has a detail view** — clicking a row opens it: the photos waiting to go online (removable one by one), the title, the date, the visibility toggle for share-link galleries, the address, and Unpublish. Destructive steps confirm in place, naming the gallery and saying what stays, instead of a browser `confirm()` box.
- **The chevron stepper is now a sidebar of places** — the workflow steps claimed a sequence that never existed: every screen left of the active one was greyed out as if it were done, and four of the six entries (Libraries, Published, Settings) were never steps at all. They are now a sidebar grouped in working order — Cull (Folders, Marked for deletion, Organize), Catalog (Libraries, plus one entry per library), Publish (Published) — with Settings pinned to the bottom. Entries are real links, so **the browser's back button, deep links (`#folders`, `#marked`, `#organize`, `#libraries`, `#published`) and "open in new tab" work for the first time**; the current place is marked with `aria-current`. A count appears only where something waits for you (photos marked for deletion). The sidebar collapses to an icon rail with `\` and the info panel with `I`, both remembered between sessions; collapsed, the info panel stays a full-height rail instead of vanishing. The mode-switch slide animation is gone, "Select" and "Review" are now called "Folders" and "Marked for deletion", and the `+` that used to hide inside the Libraries step became a "New library…" button on the Libraries screen. Keyboard shortcuts 1–5 are unchanged. See [ADR-0028](doc/architecture/adr/0028-places-not-workflow-steps.md).
- **New design tokens and typography** — the Hüpattl! design tokens are replaced with the rams-design tokens: a slightly different warm neutral ramp, one meaning per signal colour (orange for the primary action, green for confirmed, yellow for time passing, red for attention), and radii of 2/4/8 px instead of 6/10/14 px. **IBM Plex Sans is now the interface font**; IBM Plex Mono is kept for data only — file names, paths, EXIF values, coordinates and counters, with tabular numerals so changing digits no longer shift the layout. The accent orange moves from `#d35400` to `#E85D04` (`#F07A2A` in dark mode), which reaches the required contrast against its label colour; the logo mark follows the accent. Both fonts are now **self-hosted** (latin and latin-ext WOFF2 subsets, ~90 KB for the faces a German or English UI actually uses), so the interface looks the same offline and no longer calls the Google Fonts CDN. See [ADR-0030](doc/architecture/adr/0030-rams-design-tokens.md), which supersedes ADR-0018.
- Replaced the Build/Channels-actions/Deploy/Published workflow with a collect-then-publish model: "Add to channel…" defers export/generation until you explicitly Publish, which now includes a review step before any deploy.
- The Published tab's Edit action is a small dialog (title plus the Unlisted toggle) rather than a browser prompt.

### Fixed
- **An album stopped being listed twice** — adding a photo to an album that already contained it listed it a second time on the album page, in the register and in the ZIP (the exported file had the same name, so the album simply held it twice). Photos are now merged by file, each once and in order, and rebuilding an album (Publish again, or a site rebuild) removes repeats an older run left behind.
- **An album that does not answer can be published from its detail view** — when the address did not answer, the detail view offered only "Check again", so an album that had simply never been uploaded could not be put online from there. "Publish again" now sits next to it.
- **A website album's address pointed at the wrong page** — the album's address in Galleries (and so the reachability check and "Open in browser") was `<site>/<slug>/`, but a website keeps its albums under `<site>/albums/<slug>/`. Every album of every website destination therefore showed "Not reachable" although it was online.
- **A website published from two installations keeps all its albums** — the album list lived only in `site.json` in one machine's output folder, so building an album on the second machine wrote an `index.html` and a `sitemap.xml` that listed only that machine's albums and dropped the other's from the site's navigation and from search engines. The list is now kept one file per album in the shared channel directory (`<channels-dir>/albums/<channel>/<postID>.json`), and every build writes the index and sitemap from it. A build only ever writes the albums it touched, so one machine cannot delete the other's. `site.json` stays as a local cache. Albums published before this change are adopted from `site.json` the first time the register is read while still empty. See the [feature document](doc/features/done/2026-09-23-rebuildable-site-state.md).
- **A photo's XMP sidecar travels with it** — renaming or moving a photo left its `.xmp` behind under the old name. The sidecar holds the publication record ([ADR-0027](doc/architecture/adr/0027-per-album-publication-meta-keys.md)) — which album on which destination a photo went to — so the photo lost that history silently and an orphan stayed on disk. Copy, move, rename and batch rename now carry it, batch rename through both of its passes, so a set of names being swapped does not make two sidecars collide where the photos do not. This is the first step towards publishing a website from two installations; the plan is in `doc/features/done/2026-09-23-rebuildable-site-state.md`.
- **"Show in Organize" works from a library again** — with photos selected it did nothing at all: the reason it could not be used was handed to the selection bar under the wrong key, so the button was never disabled and never said why, and a click fell through silently. Photos in a library are all in the folder that is open, so that folder is now the one Organize opens, with them already selected; a folder picked on its own still opens itself. When a selection genuinely cannot name one folder — two folders at once, or search results from several — the button is disabled and says so.
- **"Remove location…" threw instead of asking** — the button added in phase 9 called a confirmation step that was never written, so clicking it did nothing but raise an error in the console. It now asks in place, naming how many photos it would strip, and removes on confirmation.
- **The statistics drew their axes with no colour** — `chartColors()` read `var(--border)`, a token renamed in ADR-0030, so every axis and grid line came out with an empty colour string.
- **Two `.modal` rules overrode each other** — the dialogs inherited whichever came last in the stylesheet, which is why they never looked quite the same.
- **Keyboard hints were plain text** — the `key` class marking a keyboard hint (F5, Esc, Tab) has been used since phase 9 but never had a rule, so the hints read as ordinary words. They are framed mono chips now, wherever they appear.
- **A gallery could say "Online" and "not reachable" at the same time** — the state and the link check were rendered as two independent labels, so a gallery whose address did not answer showed a green "Online" above a red "Not reachable · 03:33". "Online" means uploaded *and* answering, so a failed check now replaces it; in the other states ("Changes not online", "Built, not uploaded") the check is still shown beside the state, because both can be true at once. The gallery detail showed no check result at all, and its "Check again" was styled as the screen's primary action although it publishes nothing.
- **Scanning a library from the Libraries list threw instead of updating the row** — the row's photo count and indexed date were written to an element the redesign had renamed, so a successful scan ended in a `TypeError` and the row kept the old numbers.
- **The collapsed sidebar kept its words** — the rule that hides the labels, the group headings, the wordmark and the per-library entries had lost its braces, so collapsing the sidebar produced a narrow column of clipped text ("F…", "Paula…") instead of a rail of icons.
- **Four orange sliders in one filter panel** — a chosen range is state, not the screen's one primary action, so the sliders are drawn in the foreground colour.
- **The Libraries list was unusable on a phone** — the head's controls overlapped its own title, and the scan, sort and reorder buttons were offered although a phone is for browsing. The head wraps now and only what reads is left.
- **The location map stopped appearing, and said nothing about it** — MapLibre was loaded from an unversioned CDN URL, and MapLibre 6 dropped the UMD build that URL pointed at. The request started returning a 404 page, Chrome refused it for a script tag (`ERR_BLOCKED_BY_ORB`), and the Info Panel rendered an empty box that looked exactly like a photo with no location. MapLibre 5.24.0 and its stylesheet are now vendored and served from the binary, like the D3 bundle ([ADR-0031](doc/architecture/adr/0031-vendor-maplibre.md)) — so the map also works offline — and if the library ever fails to load, the panel says so instead of showing a blank rectangle. Tiles still come from OpenFreeMap.
- **A destination's output folder is now stored and shown as an absolute path** — a folder picked with the folder browser is relative to the browse root, which read as a path relative to the server's working directory everywhere else. Saving a destination now stores it absolute (an empty path still means the default under the library directory), the channels API reports the directory actually in use as `outputDir`, and the destinations list and form show that instead of the stored fragment. Existing configurations are not rewritten: `channels.json` may be shared between installations ([ADR-0023](doc/architecture/adr/0023-shared-channel-config-directory.md)), where one machine's absolute path is wrong for the other — they keep resolving as before until you save that destination.
- **A destination with a custom output folder could lose its galleries, depending on where the app was started from** — a folder picked with the folder browser is stored relative to the browse root (`Users/you/Pictures/…`), but `Store.OutputDir` handed that string straight to the filesystem, so it was resolved against the server process's working directory instead. Launched from `/` it happened to be right; launched from anywhere else the same configuration pointed at a directory that does not exist, and every gallery of that destination silently vanished from the Galleries overview — the statefile was simply never found. Relative output paths are now resolved against the browse root, and `OutputDir` always returns an absolute path.
- **Publishing a gallery silently re-dated it** — the publish dialog defaulted "Updated date" to today, so refreshing an unchanged gallery moved it to the top of the site and rewrote the date in its photos' XMP sidecars. The date belongs to the gallery: it now defaults to the date the gallery already carries, and only a date you change is sent.
- **Discarding a draft left its photos marked as pending forever** — `DELETE /api/channels/{slug}/drafts/{draftID}` removed the draft but not the `pending:<slug>` library-meta markers it had written, so the Info Panel kept showing those photos as collected into a gallery that no longer existed, and the stale keys stayed in the tag-chip autocomplete. Removing a single photo from a draft had the same gap. Both paths now clear the markers, the per-channel one only once no other draft of that channel still holds the photo.
- **A photo published to several albums of one channel only ever showed the most recent one** — the Info Panel's Publications card read the unqualified `built:<slug>:title` key, which every publish to that channel overwrites. Cards are now per album, built from the qualified `built:<slug>:<postID>` keys, with the old keys kept as a fallback for photos published before this change.
- **Re-indexing a library destroyed album history** — `indexSidecar` collapsed each channel's XMP publications to the newest one, so "Rebuild metadata" silently dropped every earlier album a photo belonged to, even though the sidecar still recorded them.
- **Adding photos to an existing gallery recorded an album id that never existed** — the publication was stamped with a freshly minted `postID` instead of the album actually written to, so XMP sidecars, library meta, and the API response all pointed at a folder that was never created.
- **A partially failed publish built a second gallery on retry** — photos that failed to export stay in the draft, but the draft had no memory of the album it had just produced, so publishing again created another album with the same title. The draft is now pinned to that album.
- **Collecting photos into a second album of the same channel cleared the first album's pending state** — the `pending:<slug>` marker was keyed per channel, so one channel could only remember one pending album per photo.
- **Two pending albums in one channel were indistinguishable in the Published tab** — every draft row had an empty album id, so status updates always landed on whichever row rendered first. Rows now carry a stable key.
- **Collecting a selection that spans several libraries created one gallery per library**, all with the same title, instead of a single gallery.
- **The "Add to" dropdown silently offered only "New gallery" when a channel's existing galleries failed to load**, which looked like the channel had none and quietly created a duplicate album. The error is now shown.
- **`drafts.json` was deployed to the public host** — it sits at the channel output root, so a gallery channel served it at `<host>/drafts.json`, exposing the filenames and library ids of not-yet-published photos along with the folder names of unlisted albums. It is now excluded from rsync alongside `site.json` and `gallery.json`.
- **Saving channel settings wiped the last-deploy status** shown in the UI: the settings form has no deploy fields, and the update replaced the whole record. The deploy status is now preserved server-side.
- **Collecting the same photo into a draft twice exported it twice** into the same gallery.

## [0.10.7] - 2026-08-30

### Fixed
- **Batch Rename failed with "invalid path" for library photos whenever the server's browse root wasn't `/`** (e.g. the NAS install, `UNTERLUMEN_ROOT_PATH=/photos`) — `app.js`'s batch-rename handler turned a library's absolute `sourcePath` into a browse-root-relative path by naively stripping only the leading `/`, which only happens to be correct when the browse root is literally `/` (desktop installs with no navigation restriction). On any other root it produced a doubled, nonexistent path that the server correctly rejected. Fixed by reusing the same absolute-to-root-relative conversion Commander's "Jump to library" already did correctly, now shared as `absPathRelativeToBoundary()` in `api.js`.
- **Info panel got stuck showing a previously-viewed folder's info after selecting a photo** — `InfoPanel.loadInfo()` cleared `data` but never `folderData`/`libraryStats`, unlike `loadFolderInfo()`, which clears both. Since rendering always preferred `folderData` over `data` when both were set, once any folder's info had been viewed, the panel kept showing that stale folder info indefinitely — even though the correct photo data had already loaded successfully in the background. `loadInfo()` now clears `folderData`/`libraryStats` too.

## [0.10.6] - 2026-08-27

### Security
- **Unescaped filenames rendered as HTML in grid/list/justified views (stored XSS)** — `entry.name`/`entry.label` were interpolated directly into `data-name`, `alt`, and item-name markup with no escaping, unlike comparable templates elsewhere that already used the existing `escapeHtml()` helper. A filename containing `">` or an HTML tag (e.g. from an SD card import, shared drive, or zip extraction) could break out of an attribute or inject markup into the page. Same fix applied to a matching gap in the channels list. All affected templates now escape filenames/paths before interpolation.
- **Path traversal in `pathguard.SafePath` via sibling-directory prefix collision** — the boundary check used `strings.HasPrefix(resolved, resolvedRoot)` with no trailing separator, so a directory whose name merely started with the root's name (e.g. a `photos-old` or `photosEVIL` next to `photos`) passed the check. A request could read/list/copy/move/delete outside the browse root by resolving into such a sibling. Affects `SafePath`, used by nearly every filesystem-touching endpoint (browse, fileops, crop, location, library, export). Fixed by requiring an exact match or a `root + separator` prefix, matching the already-correct check in `SafePathLogical` — with the separator appended only when root doesn't already end in one, so root `/` (no navigation restriction — a supported, real configuration) doesn't turn the prefix into `//`, which matches nothing and would reject every path.

### Fixed
- **Cleanup/reindex scoped to one folder could purge a sibling folder's photos** — folder-scoped SQL `LIKE` queries (`ListPhotoRefsInFolder`, `DeletePathCacheForFolder`, and the path-prefix filters behind Statistics/Timeline) built patterns like `"<folder>/%"` without escaping `%`/`_`, and SQLite's `_` wildcard matches any single character. A folder named e.g. `2024_Trip` also matched an unrelated sibling like `2024XTrip`, so "index new photos"/"cleanup" scoped to one folder could mark the sibling's photos missing and purge them from the library database. Folder-name characters are now escaped before being used in `LIKE` patterns.
- **Deleting or renaming a library-tracked file outside the library UI left a stale, broken entry** — the generic `/api/delete` and `/api/rename` endpoints (used by browse mode, Commander, and the wastebin) never notified the library manager, unlike Copy/Move which already sync on success. A deleted or renamed photo kept showing up in library view — pointing at a file that no longer existed — until a manual rescan. Delete now triggers a background library cleanup for the affected folder; rename synchronizes the library index immediately for files, and triggers a cleanup for directory renames.
- **A `sql.DB` handle could survive `DeleteLibrary` under concurrent access** — `getDB`'s handle-opening path ran unsynchronized with `DeleteLibrary`'s evict-then-remove, so a request could reopen and re-cache a `*sql.DB` for a library whose directory was being deleted, leaving a phantom in-memory handle after the delete completed. Handle creation is now serialized against deletion.
- **Cropping an oriented WebP photo cropped the wrong region** — unlike the JPEG/HEIF crop paths, `cropWebP` computed the crop rectangle against the raw, un-rotated pixel buffer instead of applying EXIF orientation first, so a WebP photo with a 90°/270° orientation tag was cropped in the wrong location.
- **External tool calls (ffmpeg, sips, heif-convert, exiftool, cwebp) had no timeout** — a malformed or pathological input file that made one of these hang could block the handling goroutine indefinitely. All external process calls are now bounded by a timeout.
- **"Open in Commander" could target the wrong pane in cross-library list-search mode** — a second, out-of-date pane-resolution helper in library mode didn't know about the list-view cross-library search pane, unlike the canonical helper used for keyboard/info-panel routing. Removed the duplicate; both now go through the same helper.
- **Scanning a duplicate file at a second path could orphan the original from the library** — content-addressed photo IDs mean indexing a byte-identical copy at a new location unconditionally repointed that photo's single database row at the new path, even though the original file was untouched and still on disk — it just silently stopped appearing in the library. Indexing now keeps pointing at the original path when it still exists on disk, only repointing when the previous location is actually gone (a genuine rename).

### Changed
- **Updated dependencies**: `modernc.org/sqlite` v1.50.1 → v1.57.0 (picks up a fix for a data-corruption bug in multi-database journal rollback; also makes the `_foreign_keys=on` DSN parameter — already set in our connection string — actually take effect, where it was previously silently ignored), `golang.org/x/image` v0.41.0 → v0.45.0, `github.com/yuin/goldmark` v1.8.2 → v1.8.5 (disables SVG in `data:` image URLs and fixes two parser crash bugs — relevant since it renders self-authored about/imprint markdown with raw HTML enabled), plus transitive bumps (`go-isatty`, `modernc.org/libc`, `modernc.org/memory`, `golang.org/x/sys`). `@playwright/test` (e2e only) v1.44.0 → v1.62.1.

## [0.10.5] - 2026-07-12

### Fixed
- **Renaming files (Batch Rename) never updated the library index** — the batch-rename endpoint performed real, correct on-disk renames but never notified the library manager, unlike Copy/Move which already sync the library on success. A photo renamed inside a library folder kept showing up under its old, now-nonexistent filename until the next manual reindex, which looked exactly like "the file moved in the app but not on disk" even though the file itself was fine — the library's database record was just never told about the new name. Batch Rename now re-indexes each successfully renamed file so its existing library record (matched by content hash) is updated in place with the new path, instead of quietly going stale.
- **Library pane didn't refresh after a copy/move that only updated an already-indexed photo's path** — `IndexFilesSync` reported "nothing changed" (and skipped the UI refresh) unless a brand-new photo was added, even when an existing photo's database record was in fact updated to a new path (e.g. a rename, or a move within the same library). The library view could then look stale until a manual reload despite the database being correct.

## [0.10.4] - 2026-07-12

### Fixed
- **Deleting a library photo could silently leave the file on disk** — `deleteLibraryPhoto` removed the photo's database record *before* attempting to remove the file, and treated a "file not found" error from that removal as success. If a photo's stored `path_hint` was stale (didn't point at the file's actual current location), the library record vanished and the API reported success, but the real file was never touched — it stayed on disk untracked, and reappeared on the next reindex. The file is now removed first; the database record is only dropped once that succeeds, and any failure (including "not found") is now reported as an error instead of a false success.

## [0.10.3] - 2026-07-06

### Fixed
- **View menu (List layout, Show names, Show details) unresponsive in library mode** — `LibraryPane` built synthetic directory/photo entries with `date` set to a JS `Date` object instead of an ISO string (`new Date(0)` for folders, `new Date(photo.indexedAt)` for photos, even though `photo.indexedAt` was already an ISO string from the API). `formatDate()` calls `.replace()` assuming a string, so switching to list view inside any library folder containing subdirectories — or any photo with no EXIF date-taken — threw `iso.replace is not a function` and silently aborted the render. Looked like the View menu buttons "did nothing." Plain browse mode was unaffected since its entries come from the Go API as real ISO strings. Added e2e regression coverage for the View menu inside library mode (previously untested — existing coverage was browse-mode only).

## [0.10.2] - 2026-07-05

### Fixed
- **Portrait Fujifilm HEIC/HIF still sideways on Docker/Linux after the previous fix** — `heif-convert` decodes the primary image plane already in final display orientation for Fujifilm-style files with no `irot` box, but copies the source file's original (now-stale) EXIF orientation tag into its output JPEG unchanged. The previous fix (0.10.1) still read that tag and reapplied it, rotating an already-correct image a second time. `heifConvert()` is now self-contained: it strips a stale non-1 tag from its own output before returning, and every caller (full image view, previews, library thumbnails, export) trusts its output directly instead of reapplying orientation. See ADR-0020.
  - Full images and newly generated thumbnails self-heal automatically (cache keys bumped, no rescan needed).
  - **Already-indexed library thumbnails do not self-heal** — a normal "Scan for new photos" only fills in missing previews. Run **Rebuild all previews** (library card → scan options dropdown) to regenerate existing thumbnails for any library containing portrait Fujifilm HEIC/HIF photos indexed via the NAS/Docker installation.

## [0.10.1] - 2026-07-05

### Added
- **Shared channel config directory** — New `-channels-dir` / `UNTERLUMEN_CHANNELS_DIR` flag decouples where `channels.json` is stored from `-lib-dir`. Lets multiple installations sharing the same photo folders (e.g. Docker on a NAS plus a native install on a Mac) share channel definitions while keeping the SQLite database, thumbnails, and search index independent and local to each machine. Defaults to `-lib-dir` when unset, so existing single-installation setups are unaffected. See ADR-0023.

### Fixed
- **Portrait HEIF/HIF orientation on Docker/Linux** — Cameras such as Fujifilm X-T50 store portrait rotation in the EXIF orientation tag rather than the HEIF container's `irot` box. When converting HEIF without `sips` (Docker/Linux), the `irot`-only lookup returned "no rotation" and images were displayed in landscape. The fix reads orientation from the JPEG output's EXIF first, then falls back to the container `irot` box, and finally to the embedded EXIF orientation tag. Orientation is now always baked into pixels before thumbnails are resized, ensuring consistent display regardless of browser EXIF support. (Affects thumbnails, full-image view, and library thumbnail generation.)

## [0.10.0] - 2026-06-28

### Added
- **Image title field** — Per-photo title (short label/slug, like Lightroom's Title field) editable in the info panel in library mode. Stored as `dc:title` in an XMP sidecar (standard Dublin Core field, compatible with Lightroom, Capture One, etc.) and mirrored to the library database. The title appears at the very top of the info panel above the File section. Available as `{title}` token in batch rename — automatically slugified (lowercase, spaces and symbols replaced with hyphens).
- **Publications section in info panel** — Publication records (`published:*` metadata) are now shown as a dedicated "Publications" section with compact cards instead of raw key-value rows in the Meta section. Each card shows the channel name and publication date; deleting a card removes all related publication metadata.
- **Read-ahead prefetch** — The viewer now prefetches the next two images on navigation, reducing latency when browsing photos from a NAS. HEIF/HEIC images also benefit from a server-side in-memory LRU cache (20 entries) and improved HTTP cache headers (`Cache-Control: private, max-age=3600` with ETag), enabling browser caching for the duration of a session.
- **Generated site — mobile UX improvements** — The published photo-album website is now better optimised for phones and tablets:
  - **Back button** is now a pill-shaped button with a 44 px touch target instead of a bare link.
  - **Overflow menu** — on screens ≤ 600 px the "Download all photos" button and theme toggle collapse into a `⋯` menu that opens as a dropdown. Desktop layout is unchanged.
  - **Full-screen lightbox with swipe** — tapping a photo opens a true full-screen viewer (black background, image fills the entire screen, `object-fit: contain` for correct aspect ratio in portrait and landscape). On touch devices the arrow buttons are hidden; swipe left/right navigates between photos. Arrow keys and the ✕ button still work everywhere. `viewport-fit=cover` allows the lightbox to reach the edges of iPhones with a notch or home indicator.
  - **No horizontal scroll** — the long contact URL in the footer could push the layout wider than the viewport on narrow screens; the footer now wraps and contact links truncate with an ellipsis. `overflow-x: hidden` on `html` is an additional safety net.
- **Unpublish photo from site channel** — Deleting the `published:{channel}` meta key from a photo in a site-export channel now performs a full unpublish: removes the photo from `site.json`, deletes the exported file and thumbnail, rebuilds the album ZIP, and regenerates album HTML and the site index. Related sub-keys (`account`, `title`, `postid`) are also removed. Photo IDs are now stored in `site.json` entries so future unpublishes are reliable even if the source file is renamed.
- **Rebuild site reconciles with library** — "Rebuild site" now cross-checks every photo in `site.json` against the library DB and the file system. Photos whose exported file is missing from disk, or whose `published:{channel}` meta was removed, are pruned before regenerating HTML. The album ZIP is also always rebuilt during a rebuild so stale entries can't linger.
- **Album ZIP rebuilt on rebuild** — Rebuilding a site channel now always regenerates `photos.zip` for every album (not only when new photos are added).

### Fixed
- **Backspace/Delete key in library thumbnail grid** — Pressing Backspace or Delete while viewing the thumbnail grid in library mode now marks the focused or selected photo(s) for deletion (matching browse mode behaviour). Previously only the fullscreen viewer responded to these keys in library mode.
- **Trash icon missing after viewer deletion** — Photos marked for deletion inside the fullscreen viewer now show the trash icon on their thumbnail immediately after the viewer closes. Previously the `marked-for-deletion` class was not applied to the thumbnail DOM until the next manual re-render.
- **Batch rename in library mode** — Batch rename now works correctly when invoked from a library folder view, the filter/search pane, or cross-library search results. Previously all library-mode batch renames yielded "invalid path" because file paths were not translated to server-boundary-relative paths before validation.
- **Rebuild re-exports from library** — Rebuilding a site channel now re-exports any photo whose exported file is missing from disk, using the original source file from the library. Wiping the site output folder (or just `albums/`) and then rebuilding fully restores the site — photos, thumbnails, ZIPs, and HTML are all regenerated. Fixed a related bug where deleting the `albums` folder before rebuilding silently emptied `site.json` (the prune step was treating a missing album directory as all photos being absent from disk).
- **Fully-qualified publish metadata** — Photos published to a site or gallery channel now receive a `published:{channel}:{postID}` metadata tag in addition to `published:{channel}`, recording which specific album each photo belongs to. Rebuild and unpublish both use and clean up the qualified key. This fixes a precision gap where the rebuild prune check could not distinguish between photos in different albums of the same channel.
- **Avatar/logo upload accepts large source photos** — The portrait and logo upload in channel settings now accepts files up to 30 MB (previously 5 MB / 2 MB) and automatically downscales the image to 800 px on its longest side, re-encodes as JPEG, and applies EXIF orientation before saving. Any standard JPEG or PNG can be dropped in directly without pre-processing.
- **Avatar/logo upload now refreshes the site** — Uploading or removing the author portrait or logo in the channel settings for a site-export channel now automatically triggers a site rebuild, so `about.html` and the masthead reflect the change immediately without requiring a manual "Rebuild site" click.
- **Library scan scope** — "Scan for new photos" in the library browser now scopes the scan to the selected folder(s). If one or more folders are highlighted (but not navigated into), each is scanned in sequence; if nothing is selected, the current view folder is scanned. Previously the entire library was always scanned.
- **Organize view → library auto-update** — Copying or moving files into a library folder via the Commander (Organize view) now immediately indexes the new arrivals and refreshes the library film strip. Moving files out of a library folder triggers a background cleanup of the source library.
- **Album search covers all photos** — Photos added to an existing gallery/album via "Add to" now receive the `published:{channel}:title` meta entry, so they appear correctly when filtering the library by album title. Previously only photos from the original publish batch had this entry.
- **CSP compatibility** — The theme-initialisation script (dark/light mode detection) is now served as `/js/theme-init.js` instead of an inline `<script>` block, so the app works when deployed behind a reverse proxy that enforces a strict `script-src` Content Security Policy.
- **EXIF date in list view** — The Date column in list view now shows the date taken from EXIF instead of the filesystem modification date, falling back to the filesystem date when no EXIF is available. Applies to both browse mode (populated via background scan) and library mode (read from the library database).

## [0.9.6] - 2026-06-26

### Added
- **Library sort order** — The library overview can be sorted automatically by most-recent additions (newest first) or reordered manually with ↑/↓ buttons. Sort mode and manual order both persist server-side (`settings.json` and a `sort_position` prop per library), so the setting survives browser resets and works across devices.
- **New additions badge** — A small orange dot appears next to a library card when new photos were added since the user last visited the overview. The badge clears on the next overview visit.
- **Edit library name and description** — A new Edit button on each library card opens a dialog to rename the library or update its description. Source path remains read-only. Changes are saved via `PATCH /api/library/{id}`.
- **Scan progress shows parent folder** — Progress toasts and card progress now read `"foo.jpg in "bar" · 42/102"`, making it clear which subfolder is being processed.
- **ADR-0021** — Documents the idempotent SQL migration strategy used for schema evolution in library databases.

### Changed
- **Filter button** — The Filter toggle in both the library overview and library detail view is now a plain button that appears pressed (inset shadow, darker background) while the filter panel is open, rather than a toggle switch with a sliding thumb.
- **Sort toggle pill** — The library sort controls are consolidated into a single toggle pill ("Sort by | recent additions | ⬜ | custom") instead of two separate buttons.

### Fixed
- E2E CI workflow updated to Node.js 24 (eliminates Node 20 deprecation warning) and the Playwright HTML reporter is now also enabled in CI so the report artifact is always populated.

## [0.9.5] - 2026-06-24

### Added

- **Site logo + persistent masthead** — Multi-album site pages now show a persistent two-row header on every generated page. Row 1 (always visible): optional logo image + site name (links back to the root index on sub-pages). Row 2 (sub-pages only): back arrow + current page title (album name, "About", or "Legal Notice"). The root index keeps a single-row header with the site name as `<h1>`. An optional **site logo** can be uploaded per channel via the Website tab in channel settings (stored as `site/assets/logo.jpg`); upload and remove work the same way as the author portrait. "Rebuild site" regenerates all pages with the current logo and site name.

- **Website About, Imprint & Contact pages** — Multi-album site channels can now publish personal identity pages alongside photo albums:
  - **About page** (`about.html`) — write Markdown text in the new Website tab of channel settings. Supports an optional **author portrait** (uploaded as `assets/avatar.jpg`) displayed as a circular portrait next to the text.
  - **Legal / Imprint page** (`legal.html`) — enter Markdown text for the legal notice. Required for commercial or semi-commercial sites in many countries.
  - **Contact links in footer** — optional email address and website/social URL appear in the footer of every site page (root index, album pages, About, Imprint).
  - **Navigation** — when About or Imprint pages are configured, nav links appear in the root index header; album page footers link back to both pages.
  - Markdown is rendered to HTML at publish / rebuild time (goldmark, GFM); no client-side parser needed.
  - "Rebuild site" regenerates About and Imprint pages from the current channel config.

- **Channel settings dialog tabs** — The channel editor is reorganized into four tabs (**Export**, **Website**, **Output**, **Advanced**) to keep the growing number of options manageable. The Website tab shows a hint when the export mode is not set to "Multi-album site".

- **Add photos to existing gallery / album** — The publish dialog shows an **"Add to"** dropdown when publishing to a gallery or site channel that already has galleries. Selecting one appends the new photos to the same folder, regenerates the HTML and ZIP, and records an `updatedAt` timestamp — without changing the original `publishedAt` that controls album sort order. The dropdown label shows a date range (e.g. "Summer 2025 (12) · June – August 2025") once photos are added across months. Selecting "New gallery" creates a fresh folder as before.

- **Date field in publish dialog** — The date/time input is now a plain date picker. A **`+ Time`** button reveals the time field for cases where precise ordering within a day matters. Defaults to today (noon UTC). When "New gallery" is selected the date resets to today; when an existing gallery is selected the date also defaults to today (it becomes the `updatedAt` date on the album, not the sort date). The helper text updates to clarify which role the date plays.

- **`gallery.json` statefile for single-gallery channels** — Each published gallery folder now contains a `gallery.json` tracking the photo list, title, `publishedAt`, `updatedAt`, and count. Enables listing and adding to galleries without scanning HTML files.

- **`GET /api/channels/{slug}/galleries`** — Lists existing galleries/albums for a channel (galleryExport: reads `gallery.json` files; siteExport: reads `site.json`). Returns `[{postID, title, publishedAt, updatedAt, photoCount}]` sorted newest first.

- **Library filter — sort by date taken** — Filter results in library mode are now sorted by photo taken date (newest first) by default. The existing sort dropdown gains a "Photo Taken" option as the new default; the ↑/↓ toggle reverses the order. Photos without EXIF date sort to the bottom.

- **Library filter — date range filter** — A "Date taken" filter section with From/To date inputs is now available in the library filter panel. Restricts results to photos whose EXIF capture date falls within the chosen range. Works across all libraries.

- **Publish from filter results** — The Publish button in the single-library detail view is now active when photos are selected from EXIF filter results, not only from the folder tree. In the cross-library list view a new Publish button appears in the header; it enables whenever filter results have a selection. Photos are published using their already-resolved IDs (no extra API lookups). If a cross-library selection spans multiple libraries, publish (plain and gallery/site export) runs one call per library group. ZIP download requires all selected photos to be from one library.

- **In-app folder picker** — A new in-browser directory browser replaces the OS-native folder picker (`osascript`/`zenity`) in the export dialog. Works in desktop and server/container mode alike. New `GET /api/browse/dirs` endpoint returns subdirectories at a given path.

- **Export "Save to folder" in server mode** — The export dialog now shows the full output section (folder save + ZIP download) in server/container mode. Folder paths can be typed as root-relative (e.g. `exports/batch`); absolute paths are still accepted in desktop mode.

- **Channel publish "Download ZIP"** — The publish dialog gains a **Download ZIP** button alongside the existing **Publish** button. It exports selected photos with channel settings and delivers them as a ZIP download without writing to the channel folder or updating XMP sidecars. Available in all modes.

- **Selective cache clearing from Tools menu** — The Tools menu now has a "Cache" section with a "Clear cache" button. In browse mode it evicts all cached thumbnails for the selected file(s); if a folder is focused it recursively clears cache for every file inside. In library mode the same button is available for selected photos. New backend endpoint `POST /api/cache/evict` accepts a list of absolute paths and calls `EvictFile` per file (or walks directories recursively). Feedback: Tools button disables while running, toast shows "Clearing cache…" then "Cache cleared for N file(s)".

- **Library scan shortcuts in Tools menu** — When browsing inside a library (`App.mode === 'library'`), the Tools menu gains a "Library scan" section with "Scan new", "Re-index", and "Cleanup" buttons. These call the same SSE-backed library API endpoints as the library overview card buttons. Progress streams as a live toast ("Scanning… 15/100 · filename"); on completion a toast shows "Done — N photos". Existing "Make library" entry hides when in library mode.

- **Chip autocomplete filter in library search** — The library filter panel now includes a "More filters" chip input below the existing sliders and dropdowns. Click **Add filter…** to pick a filter namespace and then a value. Multiple chips combine as AND conditions. Chips can be removed with ×, Backspace on an empty input removes the last chip, and Reset filters clears all chips. New backend endpoints: `GET /api/library/meta-keys`, `GET /api/library/meta-values`, `GET /api/library/album-titles`, `GET /api/library/exif-fields`.

- **All indexed EXIF fields available as chip namespaces** — The chip filter now exposes every distinct field present in a library's `exif_index`, not just a fixed set. Fields like `Orientation`, `Make`, `Software`, `ColorSpace`, `MeteringMode`, `SceneCaptureType`, and any Fujifilm-specific tags appear automatically. Fields already covered by numeric sliders (shutter, aperture, focal length, ISO) are excluded to avoid overlap.

- **Human-readable EXIF value labels in chip filter and info panel** — A new shared `exif-labels.js` module provides decode tables for Orientation, Flash, White Balance, Metering Mode, Exposure Program, Exposure Mode, Color Space, Scene Capture Type, and more. The chip autocomplete shows "Normal" instead of "1" for Orientation, "Fired" / "No flash" for Flash, etc. The info panel uses the same tables (eliminating duplicated decode logic). The raw stored value is still used for the backend query; only the display label changes.

- **SEO-ready static site output** — Published multi-album sites now include:
  - **Slug-based album folders** (`albums/paula-at-home/` instead of `albums/<postID>/`). Slugs are auto-derived from the album title and stored in `site.json`; albums published before this change fall back to their postID folder for backward compatibility.
  - **Static `<figure>` tags** — Image elements are now generated server-side in Go instead of injected by JavaScript at runtime. Search crawlers see all photos immediately without executing JS. The first two images per gallery use `loading="eager"` (better Largest Contentful Paint); the rest stay lazy.
  - **`<meta name="description">`** — Auto-generated from photo count and date range.
  - **JSON-LD structured data** — An `ImageGallery` (album pages) or `CollectionPage` (root index) schema block is embedded in every page `<head>`.
  - **Better image alt text** — Changed from filename to `"Album Title – Photo N of Total"`.
  - **Unique `<title>` tags on album pages** — Now formatted as "Album Title | Site Title".
  - **`robots.txt`** — Generated in the site root on every publish and rebuild. If a Site URL is configured, a `Sitemap:` line is included.
  - **`sitemap.xml`** — Generated when a Site URL is set in channel settings; lists the index page and every album URL as absolute URIs.
  - **`<link rel="canonical">` + OG tags** — Emitted when a Site URL is configured: canonical link, `og:title`, `og:description`, `og:image`.
  - **Site URL field in channel settings** — Optional `https://example.com` base URL in the channel settings panel. When set, enables canonical links, OG tags, and absolute sitemap URLs.

### Changed

- **Generated website footer** — The "Built with Unterlumen" footer now links to the product page at huepattl.de and includes an orange heart icon. A GitHub icon linking to the repository is added alongside it. Applies to multi-album site (root index and album pages) and single-gallery exports.
- **Generated website icons** — Replaced thin Unicode arrow characters with clean SVG icons: chevron arrows for lightbox navigation and back-to-albums, a download icon for the ZIP link. Applies to both site and single-gallery templates.
- **Generated site album date** — The date shown under each album card on the site index now shows a range (e.g. "June – August 2025") when photos have been added across different months, instead of only the original publish date.

- **Library scan operations — clearer labels, folder scope, and two new options** — The scan actions in both the Tools dropdown (grid/library view) and the library overview card have been reworked. All five operations in the Tools dropdown are scoped to the current browsed folder; the library overview card applies them to the entire library:
  - **Scan for new photos** — adds files added or changed since the last scan (mtime/size fast-path; unchanged files are skipped). Former label: "Scan new and changed".
  - **Rebuild metadata & previews** — forces a full re-index of every file in scope: re-extracts EXIF from the source file (picking up changes made by external tools such as exiftool), deletes any existing thumbnail from disk, and regenerates it from scratch. Publications, ratings, and tags are preserved. Former label: "Re-index (full)".
  - **Generate missing previews** *(new)* — uses the path cache to skip re-hashing; only generates thumbnails absent from the database or missing on disk. The cheapest recovery option for fixing gaps without touching anything that already has a thumbnail.
  - **Rebuild all previews** *(new)* — uses the path cache to skip re-hashing; deletes and regenerates every thumbnail without re-extracting EXIF. Faster than "Rebuild metadata & previews" when EXIF is known to be correct and only the thumbnails need fixing.
  - **Remove deleted photos** — removes library entries whose source files no longer exist on disk. Former label: "Cleanup deleted".

### Fixed

- **HEIC thumbnails missing in Podman/Linux containers** — `heif-convert` (the primary HEIC decoder on Linux) may exit with a non-zero code when it encounters unrecognised metadata in Fujifilm HEIC files, even though it still writes a valid JPEG output. The conversion pipeline now checks the output directory regardless of the exit code and only falls back to an error when no output file was produced. The `heif-convert` tool is also now shown as a separate row in the Dependencies dialog on Linux so users can immediately see if it is installed.

- **"Rebuild metadata & previews" was not a true re-index** — The previous re-index implementation cleared the path cache and re-called `indexFile`, which fast-pathed already-indexed files and only generated a thumbnail if `thumb_path` was empty in the database — it did not re-extract EXIF or replace existing (potentially broken) thumbnails. The operation now calls `forceReindexFile` for every file: EXIF is re-read from the source, any existing thumbnail is deleted from disk and regenerated from scratch regardless of what was previously recorded.

- **Missing HEIC thumbnails not regenerated on "Scan for new photos"** — When HEIC thumbnail generation failed during initial indexing, subsequent scans hit the mtime/size fast-path and never re-attempted `ensureThumbnail`. The fast-path now checks whether a thumbnail is present in the database for HEIF files and calls `ensureThumbnail` if it is missing.

- **Library card scan menu clipped by card border** — The library overview card had `overflow: hidden` (to clip the filmstrip to the card's border-radius), which also clipped the absolutely-positioned scan dropdown. The card now uses `overflow: visible`; the filmstrip carries its own bottom corner radius directly, preserving the rounded appearance.

- **cwebp added to Docker/Podman image** — `cwebp` (from the `webp` package) is now included in the container image as a fallback WebP encoder for cases where the bundled ffmpeg lacks `libwebp`. On Debian bookworm's standard ffmpeg this path is not needed, but the package ensures WebP export works in custom or stripped builds.

- **Full-size gallery images shown rotated 180° in lightbox** — When exporting with ExifMode "keep" or "keep_no_gps", the pipeline correctly baked the EXIF orientation into pixels but failed to reset the Orientation tag to 1 in the output. The `exiftool -Orientation=1` invocation was silently ignored by exiftool 13.x when a PrintConv string value like `"Horizontal (normal)"` is expected instead of the integer `1`. The fix adds the `-n` flag (raw numeric values) to the exiftool args so `-Orientation=1` is written as the integer 1 ("Horizontal/normal"), matching the already-rotated pixel data.

- **Portrait HEIC/HEIF images exported as landscape** — `sips` (the macOS HEIF decoder used during export) preserves the EXIF Orientation tag in its JPEG output without baking the rotation into pixels. The export pipeline was not reading that tag from the sips output, so it decoded raw landscape pixels and exported them as-is — leaving portrait photos rotated 90°. The pipeline now reads the orientation from the sips JPEG and applies the pixel-space rotation before encoding. The same treatment is applied to the `heif-convert` (Linux) path for consistency. Additionally, when EXIF is re-injected with "keep" or "keep_no_gps" ExifMode, the `Orientation` tag is now reset to 1 after copying so it matches the already-rotated pixels and prevents double-rotation in viewers. WebP exports with a rotated source additionally had a dimension-swap bug in the ffmpeg scale filter; that is also fixed.

- **Album title written to `photo_meta` immediately at publish time** — Previously `published:<channel>:title` was only stored when the library was re-indexed (via `indexSidecar` reading the XMP). Now both the regular and gallery publish paths write the title directly to `photo_meta` at publish time, so `album:` chip filters and the album-titles autocomplete reflect new albums without requiring a manual re-index. Existing publications made before this fix can be backfilled by running Re-index from the Tools menu.

- **Chip autocomplete dropdown visibility** — The dropdown now has an accent-coloured border (matching the selection ring on photos), a layered drop shadow with a warm orange ambient glow visible on dark backgrounds, and a minimum width of 280 px so it extends beyond the narrow sidebar rather than being clipped to its width.

- **Publish dialog — album title required for site export** — Publishing to a multi-album site channel now validates that an album title is provided. If the field is left blank, an error message is shown and publishing is blocked rather than silently falling back to a titleless export.

- **Cross-library gallery/site export** — Publishing photos selected from a cross-library search to a gallery or site album no longer fails with "Gallery export is not supported when photos span multiple libraries." Each library group is now published sequentially into the same album; subsequent groups are added to the album created by the first call. Progress shows "Library N of M:" when multiple libraries are involved.

- **Keyboard shortcuts firing inside date inputs (Safari)** — Arrow keys, number keys, H, Backspace, and Delete were incorrectly intercepted while a date input was focused in Safari. Safari's `input[type="date"]` sends `keydown` events with a retargeted `e.target` (the outer `<input>` element) rather than the internal year/month/day segment that actually has focus, so the previous `e.target.tagName === 'INPUT'` guard only worked for some segments. The input focus guard is now centralised in `GlobalKeyboard._isInputFocused(e)`, which combines a `focusin`/`focusout` flag, `e.composedPath()` traversal, and a `document.activeElement` fallback to reliably detect any focused form element across shadow DOM boundaries. All redundant per-shortcut `tagName` checks have been removed. The `input.blur()` workaround in the date filter that forced keyboard focus away after every date change is also removed.

## [0.9.4] - 2026-06-23

### Fixed

- **WebP export on macOS failing with "Encoder not found"** — The default Homebrew ffmpeg (8.x) is built without `libwebp`, causing WebP export to fail silently with a cryptic error. The fix detects ffmpeg's WebP encoder support at startup; when absent, it falls back to `cwebp` (from `brew install webp`). The cwebp path uses ffmpeg for decoding (handling HEIC/HIF multi-tile files with `-pix_fmt rgb24` to avoid 16-bit PNG incompatibility and `-vf` scale filter conflicts), then `cwebp -resize` for scaling and encoding. The export modal disables the WebP button when neither encoder is available; the deps dialog shows `cwebp` as a separate entry with per-OS install instructions when ffmpeg lacks `libwebp`.

## [0.9.3] - 2026-06-05

### Fixed

- **HEIC thumbnails failing for standard Fujifilm HEIC files** — Added `libheif-examples` (`heif-convert`) to the Docker image. Fujifilm's standard HEIC files (`DSCF*.heic`) carry no embedded JPEG preview stream that ffmpeg can parse, causing ffprobe to report "moov atom not found" and all fallback paths to fail. `heif-convert` from libheif decodes these files natively. Film Simulation Bracket files (`_DSF*.heic`) were unaffected because they embed a JPEG preview stream that ffprobe can find directly. Users running unterlumen outside Docker should install `libheif-examples` (Debian/Ubuntu) or `libheif` (Homebrew/Arch) alongside ffmpeg for full HEIF coverage.

## [0.9.2] - 2026-06-04

### Fixed

- **Photo viewer fills available space on large monitors** — The viewer's "fit" zoom mode now correctly upscales photos to fill the viewport on high-resolution displays. Previously `max-width/max-height: 100%` prevented upscaling, so photos whose native CSS-pixel dimensions were smaller than the viewport (e.g. on a 32" 1440p display with DPR=1) rendered at natural size with large margins. Changed to `width/height: 100%; object-fit: contain`, and updated the crop-tool overlay positioning to compute the rendered image rect within the `object-fit` box.

- **About dialog shows correct version in container builds** — The Docker image now receives the release tag via a build-arg (`VERSION`) and bakes it into the binary with `-X main.Version`. Previously the container always displayed "dev".

- **Library creation works in server/container mode** — Creating a library by right-clicking a folder in Browse mode (or typing a path manually in the New Library dialog) now resolves the path correctly when Unterlumen is started with a root other than `/` (e.g. `UNTERLUMEN_ROOT_PATH=/photos` in a container). Previously the submitted path was interpreted as a filesystem-absolute path, causing "sourcePath must be an existing directory" for any root-relative path. The dialog placeholder is also updated to show the expected root-relative format.

### Changed

- **Camera × lens bars in folder info panel** — The CAMERA section in the library folder info panel now shows proportional horizontal bars instead of plain text rows. Each entry displays the count label (`Nx`) in front of the bar, with the camera/lens name printed below the bar on its own line. Long lens strings wrap naturally without disrupting the bar layout.

## [0.9.1] - 2026-05-26

### Added

- **Instant folder info in library mode** — The folder info panel in library mode now loads from the indexed database instead of walking the filesystem on each click. Photo count, total size, date range, subfolder treemap, and file type breakdown are returned in milliseconds. After each scan, all folder stats are pre-computed in a background goroutine so first-access latency is zero. Browse-mode folder stats (filesystem walk with depth histogram) are unchanged. Treemap cells now show a tooltip with the full folder name, size, and item count on hover — especially useful for small cells where labels are hidden.

- **Library thumbnail fast path in organizer mode** — When browsing a folder in the organizer that is covered by a library's source path, thumbnails for already-indexed photos are served from the pre-generated library JPEG (1200 px) rather than decoded from the original file. This eliminates sips/ffmpeg processing for HEIF files on every browse-cache miss. A small library name badge appears in the breadcrumb row to indicate the current folder is tracked by a library.

- **Auto-index new files after copy/move into library folder** — When files are successfully copied or moved into a library folder, an incremental scan (`scan-new`) starts automatically in the background. Newly arrived files are indexed and thumbnailed without requiring a manual "Scan new" trigger. The scan joins the normal SSE progress stream if a client is watching.

### Fixed

- **Navigation no longer blocked during folder load** — Clicking a subfolder while a large directory is still loading now works immediately. The previous in-flight request is cancelled (browser shows it as cancelled in DevTools) and the new folder loads right away. Previously the click was silently ignored until the current load completed.

## [0.9.0] - 2026-05-24

### Added

- **About dialog** — Clicking the Unterlumen logo/title in the header opens an About dialog with the GitHub repository link, author contact, and legal disclaimer.

- **Folder metadata panel** — Clicking a folder in browse or library mode now loads it in the info panel. The panel shows folder name, path, total size, file count, subfolder count, and max nesting depth. A squarified SVG treemap visualises immediate subfolders by recursive size (click any segment to navigate into it). A nesting-depth histogram shows how deeply each subfolder branches. In browse mode a file-type breakdown lists all extensions found recursively. In library mode, EXIF-based sections are added: shooting date range, format breakdown, top camera × lens combinations, and a 24-hour shooting-activity chart.

- **Home button in breadcrumb navigation** — In browse and commander modes, a home icon button appears next to the up-dir arrow in the breadcrumb row. Clicking it navigates to the OS home directory when the app can reach it (desktop mode; boundary is `/`), or to the boundary root when the app is restricted to a specific folder. The button is disabled when already at the home target. The backend exposes the resolved home path via a new `homePath` field in `/api/config`.

- **Slideshow multi-track built-in music** — The "Built-in" audio option now shows a checklist instead of a single dropdown. Any combination of the three built-in tracks can be selected; they play sequentially and loop forever. An "In order / Shuffled" sub-toggle controls playback order. Track selection and order preference are persisted across sessions.

- **Film simulation "Show photos without" toggle** — The Film Simulation chart now has a pill toggle (off by default) that includes or excludes photos with no Fujifilm film simulation tag. Hiding the dominant "None" bar makes the distribution of actual simulations much easier to read.

- **Export folder picker** — A `…` button next to the destination path input opens the native OS folder chooser dialog (macOS: system dialog via osascript; Linux: zenity or kdialog). The selected path is filled into the input automatically; cancelling leaves it unchanged.

### Changed

- **Crop handles — larger hit target** — Resize handles on the crop selection box are now 12×12 px (up from 10×10 px) to make them easier to click and drag for fine adjustments.

- **Toggle sliders — three-label rule enforced** — Every binary on/off toggle now shows three visible labels: a purpose label, an ON-state label, and an OFF-state label, so state is readable without depending on colour alone. Concretely: the library "Filter" toggles and the statistics film-simulation toggle gain ON/OFF labels; the settings "Interface" label is renamed to "Show interface"; the slideshow loop checkbox, library filter 35mm-equivalent checkbox, statistics focal-length Native/35mm selector, info-panel map 2D/3D selector, and settings thumbnail-quality Standard/High selector are all converted to proper toggle sliders. `Toggle.create()` gains `labelOn`/`labelOff` options for contextual state labels.

- **Statistics snapshot layout** — Time of Day (radial clock) is now in row 1 next to Format, giving the most-glanceable charts top billing. Film Simulation moves to a full-width row below; it is hidden entirely when no Fujifilm film simulation data exists (e.g. iPhone-only libraries), reducing unnecessary scrolling.

- **Design system** — Applied Hüpattl! Design System v1 to the UI. Tokens now use OKLCH colour space with warm-neutral backgrounds, orange accent (`#d35400`), and IBM Plex Mono as the UI typeface. Light and dark themes are fully token-driven; the theme toggle is unchanged.

- **Library card spacing** — Cards in the library list are spaced further apart (32 px gap instead of 16 px), aligning with the design system 8 px grid.
- **Filter toggle switches** — The "Filter" button in both the library list view (cross-library) and the library detail view now use the design system's pill toggle switch (track + sliding thumb, turns orange when active) instead of a text button with a dot indicator.
- **Cross-library panel renamed to "Filter"** — The toggle button in the library list view that opens the cross-library EXIF panel is now labelled "Filter" (was "Search"), matching the equivalent button in the library detail view. The results breadcrumb likewise reads "Filter results".
- **Viewer toolbar button groups** — Zoom controls (zoom-out, Fit, zoom-in, reset) and action buttons (Crop, Delete) are now visually connected groups: 1 px separator, shared border, flush inner buttons, matching the design system button-group pattern used elsewhere in the UI.
- **Viewer info button removed** — The "Info" toolbar button is removed; the `i` keyboard shortcut and the collapsed-panel toggle are the primary controls. The collapsed panel now shows a stroked SVG ⓘ icon instead of the italic serif "i".
- **SVG navigation icons** — The Back, Previous, and Next buttons in the large-photo viewer now use stroke-based SVG chevrons instead of typographic characters (`← Back`, `‹`, `›`). The up-directory button in all grid views likewise uses an SVG arrow with even padding.
- **Photo navigation as hover overlays** — Previous and Next chevrons are now absolutely-positioned overlays that fade in on mouse-over and are invisible otherwise, so the photo fills the full window width at all zoom levels and when the UI is hidden with `h`.
- **macOS release artifact names** — macOS downloads are now named `macos_intel` and `macos_apple_silicon` instead of `darwin_amd64` / `darwin_arm64`.

### Fixed

- **Crop — stale thumbnail after apply** — After cropping an image, the server-side disk cache (thumbnails, HEIF conversions) is now evicted so subsequent requests return the updated image. The directory scan cache is also invalidated. The film strip thumbnail refreshes immediately without a page reload.

- **Crop — coordinate mismatch for EXIF-rotated images** — The crop overlay previously computed its bounds from `naturalWidth`/`naturalHeight`, which is browser-inconsistent for EXIF-rotated JPEGs. The overlay now uses `getBoundingClientRect()` directly, which always reflects the visual image area. Entering crop mode also resets the zoom level to fit, preventing the overlay from being placed partially off-screen when the user was zoomed in.

- **Crop (HEIC) — wrong region and 90° rotation after apply** — HEIF/HEIC crops now use a decode-crop-encode pipeline (sipsConvert → apply EXIF orientation in Go → cropRect → sips JPEG→HEIC) instead of `sips --cropOffset`. The previous approach was unreliable because `sips --cropOffset` uses visual coordinates while `sips -g pixelWidth/Height` returns stored dimensions; for cameras like Fujifilm that store rotation in the embedded JPEG's EXIF rather than the HEIC irot box, this mismatch placed the crop in the wrong region and produced a 90° rotated result. Additionally, `sips -s format jpeg` preserves the EXIF orientation tag rather than baking it into pixels for these files, so orientation must be applied explicitly with `extractJPEGOrientation` + `applyOrientation` before cropping. See ADR-0020.

- **Slideshow ghost image on portrait photos** — When a portrait photo followed a landscape photo, the old image remained faintly visible in the letterbox areas during the fade transition. The `.ss-frame` container now carries a `background: #000` so transparent regions in portrait (contain-fit) frames are solid black, hiding the outgoing frame behind them. Fix applies to all display modes and transition types.

- **Wastebin view not refreshing after permanent delete** — When more than five photos were selected for permanent deletion, the ProgressDialog ran asynchronously and the wastebin grid was re-rendered before any files were actually removed, leaving deleted photos still visible. The grid now re-renders only after all deletions complete, in both the single-batch (≤ 5 files) and ProgressDialog (> 5 files) code paths.

- **Statistics format legend truncation** — Format labels (JPEG, HEIF, …) were clipped by the SVG viewBox boundary. The donut SVG is now wider so all labels fit without overflow.

- **Library filter reset race** — Clicking "Reset filters" while a debounced slider or dropdown query was in flight no longer causes the reset result to be silently overridden. The reset now cancels any pending debounce before issuing its own query.
- **Overlay badges missing in library folder view** — GPS pin, film-simulation, and aspect-ratio badges now appear in library folder thumbnails when "Show details" is enabled. The library browse API now fetches GPS, film simulation, and image dimensions from the SQLite DB, and the library pane populates the badge overlay data directly from the response instead of leaving it empty.
- **Keyboard navigation in cross-library search** — Arrow keys, `i` (info panel), and all other shortcuts now work in the list-view cross-library search results pane. Previously, `getActivePaneForKeyboard()` did not know about the list-view search pane and returned `null`, silently dropping all keyboard events.
- **Focus ring invisible in dark/light mode** — Hovering or keyboard-focusing a photo in grid or justified view now shows a soft-orange pulsing ring (4 px inset, 0.9 s breathing animation) that is visible in both themes. Previously the indicator used `--border`, a token designed to match the background, making it effectively invisible.
- **Library export "invalid path"** — Exporting photos from library mode no longer fails with "invalid path". The library's source directory is now passed alongside the export request so the backend resolves file paths against the correct root instead of the browse boundary.
- **Tools menu in library search/filter results** — Set Geolocation, Export, and other tool actions now fire correctly when invoked from filter results within a library or from cross-library search results. Previously the tools menu appeared but clicking items had no effect because the search-result panes were wired without an `onToolInvoke` callback.
- **Export from library search/filter results** — Exporting photos selected in filter or cross-library search result grids no longer fails with "invalid path". Library photos are tracked by absolute filesystem paths; the export handler now accepts absolute paths in non-server-role (desktop) mode, validated by file existence.

### Security

- **golang.org/x/image** updated from v0.39.0 to v0.41.0, picking up fixes for a TIFF out-of-memory amplification (CVE-2026-33809), an SFNT/font parsing OOM (CVE-2026-33812), and a WebP panic on 32-bit platforms (CVE-2026-33813). None of the changed decoders are used by Unterlumen directly; the update is precautionary.

## [0.8.1] - 2026-05-16

### Added

- **Up-directory button** — A `↑` button now appears before the breadcrumb in every grid view (browse, library folder browser, both commander panes). The button is disabled at the root and navigates up one level on click.

### Fixed

- **Library keyboard navigation** — Arrow keys, Enter, Space, Escape, Ctrl+A, and `I` no longer stop working after the search/filter panel is opened and then closed. The active pane resolver now checks DOM visibility before returning the search-results pane, so keyboard events correctly target the visible library pane.
- **Library Escape key** — Pressing Escape in library mode now clears selections first, then navigates up one directory level (matching browse and commander behaviour). When the fullscreen viewer is open, Escape is correctly delegated to the viewer.
- **Desktop mode Chrome prompts** — Chrome no longer shows "Make this your default browser?" or the search-engine choice screen when launched via `-desktop`. Added `--no-first-run`, `--no-default-browser-check`, and `--disable-search-engine-choice-screen` flags on startup.

## [0.8.0] - 2026-05-15

### Added

- **Desktop mode** — `-desktop` flag opens the app in a Chrome/Chromium app window (no URL bar, no tab strip). The server shuts down automatically when the window is closed. Falls back to the default system browser if Chrome is not installed.
- **Desktop install** — `-desktop-install` flag runs an interactive wizard that copies the binary into a native app launcher (macOS `.app` bundle in `~/Applications`, Linux `.desktop` entry, Windows Start Menu shortcut) with an icon, so the app can be launched from Spotlight/Launchpad, the application grid, or the Start Menu without a terminal.
- `UNTERLUMEN_CACHE_DIR` environment variable and `-cache-dir` flag to configure the thumbnail and conversion cache directory (defaults to OS cache conventions; falls back to `/tmp/unterlumen-cache` when unavailable)

## [0.7.0] - 2026-05-14

### Changed

- **E2E fixture source** — Test fixtures are no longer downloaded from external URLs. `npm run setup` now copies `src/examples` (79 real-world images, 2004–2026, multiple cameras) into `e2e/fixtures/photos/`. New specs cover folder navigation, HIF thumbnails, GPS add/remove, export ZIP, crop API, and aspect-ratio rendering.

- **Focus vs. selection visual distinction** — The keyboard cursor (focused item) now looks identical to mouse hover: a subtle gray border. Selected items show a uniform 2px inset orange ring with a light orange tint, consistent across all grid positions. Previously both states used the accent orange, making them indistinguishable.

### Added

- **Cache management** — A "Cache" section in the Settings dropdown shows how much disk space the thumbnail cache occupies (in MB) and its location. A "Clear cache" button deletes all cached files immediately, with the size display refreshing afterwards.

- **Slideshow folder selection** — Clicking a folder entry in the browse or library grid now selects it (orange border; Ctrl+click for multi-select). Triggering the slideshow with folders selected plays all photos from those folders recursively — including nested subfolders. Selecting a photo clears the folder selection and vice versa.

- **Slideshow button disabled state** — The Slideshow button is now greyed out and unclickable when the current folder contains no photos and no folder entry is selected.

- **Timeline statistics** — A "Timeline" tab in the Statistics modal showing how shooting habits evolved over time. Six D3 charts: Camera usage (stacked bar with top-5 cameras), Focal length drift (median + IQR band), ISO evolution (log-scale area chart), Aperture usage (normalised heatmap), Aspect ratio mix (100% stacked area), and Megapixel timeline (max step-line + avg). Granularity auto-detects from library date span (month ≤ 4 years, year otherwise), with a manual Month/Year/Auto toggle. Timeline data is lazy-loaded on first tab click. Backed by a new `GET /api/library/timeline` endpoint.

- **Library scan modes** — A "Scan new and changed" combo button with a dropdown arrow replaces the standalone "Re-index" button on every library card. "Scan new and changed" (primary action) walks the source directory and adds new photos, updates changed ones, and re-links renamed files — without removing anything. "Re-index (full)" (dropdown) performs a full rescan that also purges deleted files. "Cleanup deleted" (dropdown) removes indexed photos whose source files are gone, without re-scanning or re-hashing. All three actions share live SSE progress; clicking while a scan is running joins the ongoing stream instead of erroring. Only one scan can run per library at a time.

- **Crop tool** — An interactive crop tool in the fullscreen viewer. Click "Crop" in the toolbar to enter crop mode, draw a rectangle on the photo, choose from free, standard (1:1, 4:3, 3:2, 16:9, 9:16 and their portrait variants), or cinema (1.85:1, 2.35:1, 2.39:1) aspect ratios, and apply. Crops are saved in-place. All metadata — including Fujifilm film simulation and MakerNotes — is preserved via exiftool. JPEG and GIF are re-encoded at high quality; PNG is lossless; WebP uses ffmpeg; HEIF/HEIC uses `sips` (macOS). Keyboard: Enter to apply, Escape to cancel.

- **Statistics modal** — A context-aware "Statistics" button in the library header shows stats for all libraries (list view), the current library (library root), or the current subfolder. Eight D3.js charts cover formats, film simulation, focal length (with 35mm-equivalent toggle), aperture, ISO, camera × lens, time of day, and a shooting calendar heatmap. D3.js v7 is bundled locally — no CDN dependency. The stats API returns deduplicated `{value, count}` pairs for histogram data instead of raw float arrays, significantly reducing response size for large libraries. A `path_hint` index is added on first startup to speed up folder-scoped queries.

- **E2E test coverage for library search and filter** — Added two new Playwright spec files (`library.spec.js`, `library-search.spec.js`) and a shared `reindexLibrary` helper covering library card UI, search panel open/close, EXIF range sliders, text filter dropdowns, the 35mm focal length toggle, the detail-view filter panel, and six API contract tests. Applied `waitForAppReady` guard to the statistics spec to eliminate a race condition with the app initialisation sequence.

- **Clean sweep after re-index** — Photos that have been deleted or moved out of a library's source directory are now fully removed from the database (along with their EXIF index, metadata, and path cache rows) and their thumbnail files are deleted from disk. Previously, missing photos accumulated as invisible dead records.

- **35mm equivalent focal length filter** — The focal length range slider in the library search panel now has a "35mm equivalent" checkbox. When enabled, the slider operates on the `FocalLengthIn35mmFilm` EXIF value instead of the native focal length — useful for comparing photos across cameras with different sensor sizes. Photos without 35mm-equivalent EXIF data fall back to the native focal length automatically. Existing libraries are migrated on startup without re-indexing.

- **Lazy loading for search/filter results** — Scrolling through EXIF-filtered or text-searched results now loads all matching photos, not just the first 100. When the user approaches the bottom of the currently loaded set, the next page is fetched from the server and appended to the grid seamlessly. Works in both the cross-library search panel and the per-library filter view. Backend limits raised to match: cross-library search now accepts up to 500 results per page, and the per-library internal fetch window scales with the requested offset so any page is reachable.

- **EXIF filter panel** — Slider-based filtering by shutter speed, aperture, focal length, ISO, camera, lens, and film simulation, available in two places:
  - **Per-library** — "Filter" button in the library detail header opens a sidebar filter panel to the left of the photo grid. Ranges are scoped to the current library.
  - **Cross-library search** — "Search" button on the library list opens the same sidebar with a library selector (defaults to "All libraries"), searching across the full indexed collection.
  - Numeric EXIF values are normalised at index time into canonical floats (`numeric_value` column in `exif_index`), handling mixed camera formats (`"1/500 s"`, `"0.004 sec"`, `"f/2.8"`, `"50/1"`, etc.). Sliders use log scale for shutter speed, aperture, and ISO (matching photographic stops); linear for focal length.
  - Custom dual-handle drag slider — no browser `<input type="range">`; handles are shaped triangles that snap correctly at the track edges.
  - Text filters (camera, lens, film sim) use exact value matching after stripping any surrounding quotes from the EXIF index.
  - 300 ms debounce; matched photo count shown in the sidebar. Results reuse the full grid/list/justified view with viewer and metadata panel.
  - New API endpoints: `GET /api/library/{id}/exif-ranges`, `GET /api/library/search`, `GET /api/library/exif-ranges` (global), `GET /api/library/exif-values` (distinct text values).

- **Global channel output** — Channel export output moves from `~/.unterlumen/libraries/<id>/channels/<slug>/` to `~/.unterlumen/channels/<slug>/`, shared across all libraries. Albums from any library now publish into the same channel directory, and site-export channels accumulate albums from all libraries into one unified site. Publishing still reads photos from a specific library; only the output path is now global.

- **Channel path buttons** — Each channel row in the Channels dialog now shows three new buttons:
  - *Copy path* — copies the channel output directory to the clipboard.
  - *Show in Files* — opens the directory in Finder (macOS), Explorer (Windows), or the default file manager (Linux); creates the directory if it doesn't exist yet.
  - *Open in Commander* — closes the dialog and navigates the left Commander pane to the channel directory.

- **Channels accessible from library list** — "Channels" button added to the library list header alongside "New library", so channel config is reachable without first opening a specific library. Rebuild site also no longer requires a library context.

- **Favicon & dock icon** — SVG favicon with dark-mode adaptive bar; 180×180 apple-touch-icon for Safari "Add to Dock".

- **Multi-Album Static Website** — Channels now offer a third export mode: *Multi-album site*. Each publish adds a new album subfolder (`site/albums/<postID>/`) with full-res photos, thumbnails, a download ZIP, and a standalone `index.html`. A `site.json` statefile records every published album (including the full photo list so pages can be rebuilt without re-exporting); from it the root `site/index.html` is regenerated on each publish. Albums are ordered newest-first by publish date — inserting an older album (via the date picker) places it correctly in the grid. Old album folders can be deleted locally after rsyncing — the statefile remembers them. Transfer with `rsync -avz site/ user@host:/var/www/` and only deltas are sent.

- **Light/Dark Theme Toggle** — All generated gallery and website pages now include a theme toggle button. Single-gallery pages default to dark; multi-album site pages default to whatever theme is configured on the channel. Visitor preference is stored in `localStorage` under the key `ul-theme` and shared across all pages of a site, including when navigating back via the browser's back/forward cache. The website uses a single shared `assets/style.css` with CSS custom properties so both themes are defined once; `assets/toggle.js` is fully static (reads the default from a `data-default-theme` attribute) and safe to cache indefinitely.

- **Rebuild Site** — A "Rebuild site" button appears in the channel list for site-export channels. Clicking it regenerates `assets/style.css`, `assets/toggle.js`, every album's `index.html`, and the root `index.html` from the existing `site.json` statefile — no photo re-export needed. Albums published before photo metadata was added to the statefile are handled by scanning the album directory on disk. Use this after changing the channel's default theme or site title.

- **Static Website Gallery Export** — Any channel can opt in to HTML gallery generation via a "Generate HTML gallery on publish" toggle in Channel Settings (the built-in Website channel has it enabled by default). When publishing to a gallery-capable channel, a `<title>` field appears in the Publish modal; the backend generates a self-contained `index.html` alongside the exported photos in a per-publish subfolder (`channels/<slug>/<postID>/`). The gallery uses static HTML with native `loading="lazy"` for SEO-friendly lazy loading without JavaScript. The folder can be transferred directly to any web host via `scp` or `rsync`.

- **Publish to Channels** — From library mode, select photos and publish them to a named channel (Instagram, Mastodon, Website, or custom). Each publish action:
  - Writes an XMP sidecar (`.xmp` alongside the original) using a custom `xmlns:ul` namespace to record channel, account, post ID, and timestamp — non-destructive and portable. Merge-safe: existing sidecar namespaces (darktable, Lightroom, etc.) are preserved.
  - Caches the publish record in the library DB (`photo_meta` keys `published:<channel>`, `published:<channel>:account`, `published:<channel>:postid`) for fast search; rebuilt automatically from sidecars on re-index.
  - Exports a platform-optimised copy to `~/.unterlumen/channels/<channel>/` with filename `<channel>_<datetime>_<basename>.<ext>`.
  - Multi-photo publishes share a **PostID** (24-char hex) linking all photos as one grouped post (e.g. Instagram carousel).
  - Three built-in channel presets (Instagram 1080px JPEG, Mastodon 1920px JPEG, Website 2400px JPEG), all fully editable.
  - **Accounts** — channels support named sub-accounts (e.g. two Mastodon logins). The publish modal shows an account dropdown when a channel has sub-accounts.
  - **Channel management UI** — "Channels" button in the library header opens a settings modal to add, edit, or delete channels. Each channel has format, quality, scale, EXIF mode, an optional handler identifier (for future upload automation), free-form handler config (key→value), and zero or more named accounts (each with their own key→value config). Channel configurations are stored globally in `~/.unterlumen/channels.json`.
  - Publish button in the library toolbar becomes active when photos are selected; a modal lets you choose channel, account, and date/time (defaults to now, can be back-dated).

- **DAM Libraries** — New "Libraries" tab (4th mode) adds optional Digital Asset Management. A library indexes a photo folder recursively into `~/.unterlumen/libraries/<id>/library.db` (SQLite via `modernc.org/sqlite` — no CGo, no external process). Features:
  - Create a library from any folder; background indexing walks all subfolders.
  - Photos are identified by SHA-256 content hash: metadata survives external renames.
  - Fast re-scan path using mtime + file size to skip unchanged files.
  - HQ thumbnails (1200px, JPEG 85) stored on disk keyed by content hash, sharded into `thumbs/<prefix>/` subdirectories.
  - EXIF metadata stored in an EAV table (`exif_index`) for full-text and field-filtered search.
  - User-defined key/value annotations per photo (`photo_meta` EAV table); inline editable in the annotation panel.
  - Missing photos (deleted from source) are marked `status='missing'`; metadata and thumbnails are preserved.
  - Re-indexing progress streamed via Server-Sent Events.
  - `--lib-dir` CLI flag and `UNTERLUMEN_LIB_DIR` environment variable override the library root (default: `~/.unterlumen`); useful for testing with temporary directories.

- **E2E integration tests** — Playwright test suite covering browse, image viewer, EXIF overlay badges, and wastebin mark/restore workflow. Tests run headlessly via `cd e2e && npm test` and are integrated into GitHub Actions CI (`.github/workflows/e2e.yml`), triggering on every push and pull request.

- **Slideshow** — New "Slideshow" button in the browse toolbar (between Tools and the status bar). Operates on selected images, or all images in the current folder if nothing is selected. An options dialog lets you set the delay between images (1–60 s), choose a transition effect (Fade, Slide, Zoom, or Instant), and pick a display style: Single image, Ken Burns (slow animated pan and zoom), 2-up (two images side by side), or 4-up (2×2 grid). Optional audio: choose a local audio file or a folder of tracks (shuffled, looping). The player shows a minimal HUD with Prev / Pause-Play / Next / Close controls that autohides after 3 seconds; keyboard shortcuts Space (pause/resume), ← / → (navigate), and Esc (close) are supported.

- **Dependency check** — New "Check dependencies" entry in the Settings menu opens a modal listing the status of all required external tools (ffmpeg, exiftool, sips on macOS). Missing or misconfigured tools are shown with a plain-language explanation and platform-specific install instructions.

- **Container image** — Docker image published to GHCR (`ghcr.io/bjblazko/unterlumen`) for `linux/amd64` and `linux/arm64`. Image bundles ffmpeg and exiftool; defaults to server mode with `/photos` as the root.

### Changed

- **Search panel performance** — Opening the library search/filter panel is significantly faster for large libraries. EXIF range queries are batched from 6 serial SQL statements into 2 (one GROUP BY for all scalar fields, one combined query for the 35mm focal-length range). EXIF ranges and distinct text values (camera, lens, film sim) are now cached in memory and invalidated automatically when a scan starts or completes — making every panel open after the first instant. The panel also shows "Loading filters…" immediately on first open instead of appearing as a blank box.

- **Statistics and timeline performance** — Opening the Statistics modal is significantly faster for large libraries (20k+ photos). Key improvements: a `date_taken` column is now stored directly in the photos table (backfilled from `exif_json` on startup), eliminating per-row JSON extraction in all shooting hours, shooting days, and timeline queries; format distribution is computed with a `GROUP BY` on a pre-computed `ext` column instead of fetching all filenames; the SQLite page cache is raised to 64 MB. Statistics and timeline results are cached in memory and invalidated automatically when a scan starts or completes.

- **Filter query performance** — EXIF filter queries now use JOINs instead of correlated EXISTS subqueries, allowing SQLite to start from the small set of indexed EXIF rows rather than iterating every photo. The unused `q` / LIKE wildcard search parameter (which was never sent by any UI element and prevented index use) has been removed.

- **"New library" button redesigned as circle-plus glyph** — The `+` affordance in the Libraries tab button is now an SVG circle-with-plus icon. When the Libraries tab is active the glyph inverts: a filled white circle with an orange plus inside. On inactive tabs it renders as a thin outlined circle. The SVG eliminates the font-baseline centering offset that made the previous text character appear slightly off.

- **Library toolbar refinements** — Several visual improvements to the library UI:
  - "New library" button removed from the library list header and merged into the top-right "Libraries" nav button as a small `+` affordance (separated by a thin line). Clicking `+` switches to library mode and immediately opens the new-library dialog.
  - "Search" (library list) and "Filter" (library detail) toggle buttons now show a small orange dot when their panel is open, rather than filling solid orange. The button returns to its default appearance when the panel is closed.
  - Vertical separator added between the toggle buttons (Search/Filter) and dialog-opening buttons (Channels) in both the list and detail headers.
  - "Channels" button now carries a `›` suffix in both the list and detail views to signal it opens a dialog.

- **Internal refactoring (ADR-0015)** — No user-visible behaviour changes; structural cleanup only.
  - Go: `src/internal/api/` flat package split into domain subpackages: `browse`, `export`, `fileops`, `location`, `batchrename`. Path-traversal guard extracted to `src/internal/pathguard`.
  - Go: `src/internal/media/exif.go` (735 lines) split into `exif.go`, `orientation.go`, `thumbnail.go`, `fujifilm.go`, `aspectratio.go`. `export.go` extraction of `decodeSourceImage`, `scaleImage`, `encodeToFormat`.
  - Go: Unit tests added for `pathguard`, `batchrename` (pattern, sanitize, conflict), `media` (EXIF date parsing, aspect ratio labels, export dimension modes).
  - JS: `browse.js` (1 174 lines) split into `browse.js` (orchestration), `browse-selection.js`, `browse-keyboard.js`, `browse-grid.js`, `browse-list.js`, `browse-justified.js`.
  - JS: `app.js` (767 lines) split into `app.js` (orchestration), `app-theme.js`, `app-wastebin.js`, `app-keyboard.js`.

### Fixed

- **"Make library" hidden in Tools menu while in library mode** — The Tools → "Make library" button is no longer visible when already in library mode.
- **"Organise: jump to folder" now works correctly when server root is `/`** — Navigating from a library folder to the Organise view (and vice-versa via "Jump to library…") was always landing at root instead of the correct subfolder when the server was started with `/` as the photo directory. Fixed boundary-stripping logic in `app.js` and `commander.js` to correctly compute the relative path for root-anchored servers.
- **"Organise: jump to folder" button now enables on folder selection** — In the library browse view, the button previously enabled as soon as any photos were selected. It now enables only when a single folder entry is selected, and clicking it opens that folder in the Organise view.

- **Library HEIF images load from cache when source volume is offline** — Opening a HEIF/HEIC photo in the library viewer no longer returns HTTP 500 when the source NAS is unmounted. Previously the conversion cache key included the file's modification time, which changed to an empty string when `os.Stat` failed (volume offline), causing a cache miss on every request. The key is now path-stable so a previously converted image is served from cache regardless of volume status. Converted JPEGs are now stored in the OS persistent cache directory (`~/Library/Caches/unterlumen/` on macOS via `os.UserCacheDir()`) instead of the OS temp directory, so cached conversions survive reboots. When a HEIF file has never been cached and the source is unreachable, the response is now 404 instead of 500.

- **Info panel opens correctly from search/filter results** — Pressing I while viewing library search or filter results now loads the focused photo's metadata immediately. Previously the panel showed "Select an image to view info" because the keyboard handler was notifying the browse pane instead of the active search-results pane, causing `infoPanel.clear()` to cancel the correct load.

- **Info panel now loads immediately when opened** — In browse mode, pressing I to open the info panel while a photo is focused now loads that photo's metadata straight away. Previously, the panel stayed at "Select an image to view info" until the user navigated to another photo and back. In the fullscreen viewer, a defensive guard ensures the info loads even if the initial trigger was missed due to a race condition.

- **Library overview header height** — The library overview header ("Libraries" with Search, Statistics, Channels buttons) now has the same fixed 48px height as the in-library detail header. Previously, it used 24px vertical padding instead of a fixed height, making it roughly 70px tall.

- **Statistics reflect all photos correctly** — The statistics modal now shows the true total across all fully-indexed libraries. When a library is actively being scanned, an amber banner informs the user how many photos are still being indexed. Libraries that could not be read (e.g. due to a database lock during heavy indexing) now surface a warning instead of being silently dropped from the totals. The Camera × Lens chart now uses a LEFT JOIN on `LensModel`, so cameras without a lens tag (smartphones, film scanners) appear as "(no lens)" rather than being excluded entirely. Histogram charts (Focal length, Aperture, ISO) show a "N of M photos" subtitle when not all photos carry that EXIF field.

- **Malformed `exif_json` no longer breaks statistics** — Photos whose EXIF could not be extracted were stored with an empty string in `exif_json` rather than valid JSON. SQLite's `json_extract()` throws "malformed JSON" on empty strings (unlike `NULL`), causing the entire Statistics and Timeline query pipeline to fail for any library containing such photos. The indexer now writes `{}` for photos without parsable EXIF. Existing affected rows are repaired on the fly.

- **Interrupted re-index no longer shows 0 photos** — If a full re-index was cancelled mid-way (network drop, power-save, crash), the library overview showed 0 photos because the cached photo count was only written at the very end of a successful scan. The count is now always updated on exit, so the overview reflects however many photos were successfully indexed before the interruption.

- **Browse mode no longer stalls on large HIF film rolls** — Standard-quality browse thumbnails now send an explicit requested size, so the HEIF/HIF thumbnail path can choose the smallest embedded JPEG preview that still fits the UI instead of repeatedly extracting a larger preview. Uncached thumbnail work is also bounded and deduplicated on the server, which prevents large folders from pegging all CPU cores during first load. Opening the fullscreen viewer no longer eagerly loads the whole filmstrip, so the selected image can appear while background thumbnails are still pending.

- **Deployed service can now find Homebrew tools (ffmpeg, exiftool)** — The launchd plist (`com.unterlumen.app`) was launched without `EnvironmentVariables`, so macOS gave the process only the bare system PATH (`/usr/bin:/bin:/usr/sbin:/sbin`). `exec.LookPath` therefore reported ffmpeg and exiftool as missing even though both were installed. The plist now explicitly sets `PATH` to include `/opt/homebrew/bin` and `/opt/homebrew/sbin`, matching the user session environment.

- **Thumbnail quality mode restored for HEIF browsing** — The browse thumbnail endpoint now receives the user's selected quality mode explicitly. In **Standard** mode, HEIF/HEIC thumbnails use the fast preview-based JPEG path and only resize when the preview is still larger than the requested thumbnail; resized results are cached by file and size. In **High** mode, HEIF thumbnails are generated from the full decoded source image and cached by size. Source-generated thumbnails for non-HEIF images are now cached as well, so repeated browsing no longer re-renders the same thumbnails on every request.

- **Slow first photo open in library mode on NAS** — The library pane previously called the browse API to list folder contents, which spawned a background goroutine reading every file over SMB to extract EXIF metadata. This saturated NAS bandwidth and delayed opening the first photo by up to 10 minutes. The library pane now reads folder contents and photo IDs directly from the SQLite database via a new `/api/library/{id}/browse` endpoint, with no filesystem reads during normal browsing. Thumbnails use pre-cached local files; full images stream on demand when a photo is opened.

- **Slow library overview load with large libraries** — Loading the library list (`GET /api/library/`) was doing a full table scan (`SELECT COUNT(1) FROM photos WHERE status='ok'`) on a table with fat `exif_json` TEXT rows. With 50 000 photos across two libraries this took 5–6 seconds. Fixed by: (1) adding an index on `photos.status`; (2) caching the photo count in `library_props` after each re-index so the overview reads a single key-value row instead of counting all photos. Existing databases are migrated automatically on startup.

- **Library folder browse path scoped to library root** — The `/api/library/{id}/browse` endpoint previously resolved the `path` parameter relative to the server's photo root directory. This meant libraries on a NAS or any path outside the server root would return empty results, and the breadcrumb showed the full native path (e.g., `Volumes / nas / Timo / Bilder / Fotos / 2024`). The endpoint now resolves paths relative to each library's own `source_path`, and the frontend always starts navigation at the library root. The breadcrumb shows a clean relative path (e.g., `Root / 2024 / June`) and updir navigation stops at the library root.

## [0.5.0] - 2026-04-08

### Added

- **Convert & Export** — Export selected images to JPEG, PNG, or WebP from the Tools menu. Options include target quality (JPEG/WebP), flexible scaling (original size, percentage, or max width/height), and EXIF metadata control (strip all, keep all, or keep all except GPS location). The modal shows per-file estimated output size and output pixel dimensions, with a toggle between fast heuristic and exact in-memory encoding. Exact estimation runs file-by-file with a progress bar labeled "Calculating exact sizes…", a counter, and an Abort button. If any output dimension exceeds the source, an upscale warning badge (!) with a tooltip is shown. Estimation errors (e.g. ffmpeg failures for WebP) are displayed inline in the file row. Totals row sums all input and output bytes, aligned under the file list columns. In local mode (no `UNTERLUMEN_ROOT_PATH`), files can be saved directly to a chosen folder or downloaded as a ZIP. In server mode (`UNTERLUMEN_ROOT_PATH` set), ZIP download is the only output option. JPEG and PNG use Go's native encoder with CatmullRom resampling; WebP uses ffmpeg with Lanczos. GPS stripping requires exiftool.
- **`POST /api/export/estimate`** — Returns per-file estimated output size for given format/quality/scale options, using either heuristic formulas or actual in-memory encoding.
- **`POST /api/export/zip`** — Converts and streams all selected files as a ZIP archive.
- **`POST /api/export/save`** — Converts and writes files to a local directory on disk (local mode only).

- **Selection-filtered viewer** — When 2 or more images are selected in the gallery, opening the fullscreen viewer scopes the filmstrip and prev/next navigation to only the selected images. Opening from a single or no selection retains the previous behavior (all images in the folder). A "Deselect" button is now visible in the status bar whenever images are selected, as an alternative to pressing Escape.

- **Film strip in viewer** — Horizontal thumbnail strip below the main image in fullscreen viewer mode. Toggle via toolbar checkbox or `F` key. Click any thumbnail to jump directly to that image. Auto-scrolls to keep the current image visible. Thumbnails are lazy-loaded for performance. Hidden by default; also hides when UI is hidden (`H` key).
- **Batch Rename** — Pattern-based batch renaming of photos using EXIF metadata. Accessible from the Tools dropdown ("Batch (Metadata)") and the commander Rename dropdown. Supports placeholders for date (`{YYYY}`, `{MM}`, `{DD}`, etc.), camera metadata (`{make}`, `{model}`, `{lens}`, `{filmsim}`, `{iso}`, `{aperture}`, `{focal}`, `{shutter}`), original filename (`{original}`), and auto-incrementing counter (`{seq}`). Features color-coded draggable token pills with tooltips, a colored highlight overlay in the pattern input, a horizontally scrollable live preview of resulting filenames, conflict detection with automatic suffix resolution, progress bar during execution, and SMB-safe filename sanitization.
- **Simple Rename** — Single-file rename option ("Single") in the Tools dropdown and commander Rename dropdown. Automatically disabled when multiple files are selected.
- **`POST /api/batch-rename/preview`** — Returns resolved filenames for a given pattern and file list.
- **`POST /api/batch-rename/execute`** — Renames files on disk using a two-pass strategy (temp names first) to handle circular renames safely.

### Changed

- **Reusable toggle switch** — All boolean toggles (Show Names, Show Details, Interface, Film Strip) now use a unified iOS-style pill toggle component with OFF/ON labels, replacing the inconsistent mix of buttons and checkboxes. CSS-only animation with accent orange for the on state.
- **Unified dropdown system** — Settings, View, Tools, and commander Rename menus now share a single `Dropdown.init()` utility and consistent CSS classes (`dropdown-wrap`, `dropdown-btn`, `dropdown-menu`, etc.), eliminating duplicated toggle logic and styling. Dropdown menus size to their content (`width: max-content`) and overflow narrow parent containers gracefully.

## [0.4.0] - 2026-03-17

### Added

- **Tools dropdown** — New "Tools" dropdown in the browse controls bar, directly adjacent to the View button. Operates on selected (or focused) images. Checks for exiftool availability on first open and shows a message if missing.
- **Set Location** — Interactive map picker (MapLibre GL) to manually set GPS coordinates on images. Click the map to place a marker, or type coordinates directly. Shows a confirmation step before writing. Preserves all existing EXIF data including maker notes. The map opens pre-centered on the image's existing GPS (if any), then falls back to a remembered user location, then requests browser geolocation once (cached in `localStorage`), then world view.
- **Remove Geolocation** — "Remove" button in the Tools → Geolocation row strips GPS EXIF tags from selected images via exiftool. Shows a confirmation modal before writing; reports success or failure inline.
- **Geolocation row in Tools menu** — The Tools menu shows a "Geolocation" label with "Set" / "Remove" buttons. The label updates to show the count of actionable images (e.g. "Geolocation (3 images)") when the menu is opened.
- **exiftool availability check** — `GET /api/tools/check` endpoint. Tools dropdown shows a message when exiftool is not installed.
- **Folder operations** — Copy, move, and delete now work on entire folders in the commander. Copying a folder enumerates its contents and shows per-file progress; moving a folder uses fast rename when on the same filesystem, with copy+delete fallback. Deleting a folder shows a confirmation dialog and removes the folder and all its contents immediately (bypasses the wastebin).
- **Progress dialog** — A reusable modal progress dialog shows per-item progress with cancel support for multi-file operations (copy, move, delete, set/remove location). Displays a progress bar, current filename, and error summary. Only shown for operations with more than 1 item (copy/move) or more than 5 items (delete, location).
- **Commander: New Folder** — "Folder" button in the commander actions column creates a subfolder in the active pane's current directory.
- **Commander: Rename** — "Rename" button renames the focused item in the active pane. Enabled when an item is focused.
- **Commander: panel captions** — Each pane now shows a "From" or "To" label indicating the active (source) and inactive (destination) pane.
- **"Photo Taken" sort** — New sort option in the view menu sorts photos by EXIF `DateTimeOriginal`. Photos without EXIF data always appear last regardless of sort direction. The existing "Date" option is renamed "File Modified".
- **Aspect ratio display** — Images show their aspect ratio (e.g. `3:2`, `16:9`) as a badge on thumbnails (when "Show details" is on) and as a row in the info panel. Unusual crops show "Custom Crop".
- **Thumbnail overlays** — New "Show details" toggle in the View menu displays colored metadata badges on thumbnails: file type (JPEG, HEIF, PNG, GIF, WebP), GPS location pin, and Fujifilm film simulation name. Badges load asynchronously. Works in grid, justified, and list views.
- **Orientation label in info panel** — The Orientation field now shows a human-readable name (e.g. "Normal", "Rotated 90° CW") instead of the raw EXIF integer.
- **`POST /api/mkdir`** — Creates a directory at the given path within the root boundary.
- **`POST /api/rename`** — Renames a file or directory to a new base name within the same parent directory.
- **`POST /api/list-recursive`** — Recursively lists all files and subdirectories under a given path. Used for per-file copy/move progress on folders.

### Changed

- **Workflow-oriented UI** — Replaced the tab-style mode switcher with a connected chevron stepper reflecting the photographer's natural workflow: Select (1), Review (2), Organize (3), each with a representative icon. Active step is orange; mode switches animate with a directional slide. The Review step shows a count badge when photos are marked for deletion.
- **Commander direction arrow** — Direction is now conveyed by a large translucent arrow SVG in the center actions panel, which flips left/right based on the active pane. Copy/Move button labels no longer show a selection count.
- **Commander: restructured actions** — Delete, Folder, and Rename buttons are grouped at the top of the actions column (non-directional). Copy and Move buttons remain near the directional arrow.
- **Inline SVG logo** — The header logo is now an inline SVG, removing the dependency on an external PNG file.
- **Thumbnail overlays on by default** — The "Show details" overlay badges (file type, GPS, film simulation) are now enabled by default.

### Fixed

- **Commander: Tools (Set/Remove Location) not working** — In commander mode, the Set Location modal never opened and Remove Location had no effect. The `Commander` class was not passing `onToolInvoke` to its `BrowsePane` instances, so tool invocations were silently dropped.
- **Grid overlay badges refresh after location operations** — After Set Location or Remove Location completes, GPS pin badges on grid items update immediately in-place. The info panel also refreshes if the focused file was changed.
- **Cache invalidation for location operations** — `handleSetLocation` and `handleRemoveLocation` now correctly invalidate the scan cache after writing.
- **Tools menu geolocation label wrapping** — The "Geolocation (N images)" label in the Tools menu no longer wraps across two lines.
- **Set Location duplicate alert** — After confirming Set Location, a redundant browser `alert()` no longer appears; the result is shown inline in the modal footer.
- **"Photo Taken" sort order** — Photos whose EXIF date equalled their filesystem mtime were silently treated as undated, causing them to sort last. EXIF dates are now always stored.
- **Date display in list view** — Dates in list view and the info panel "Modified" row are now displayed in ISO format (`2024-03-01 15:04:05`).
- **EXIF date formatting** — Info panel Dates section now displays dates as `2016-07-16 20:24:53` (was `2016:07:16 20:24:53`). UTC offset appended when present.
- **Commander buttons showing stale count** — Action buttons no longer show "(1)" when no images are explicitly selected.
- **Sticky header in commander and waste bin views** — The breadcrumb and controls stay pinned at the top while scrolling.
- **Commander copy no longer resets source pane scroll** — After a copy operation, only the destination pane reloads.
- **Escape navigates up in commander mode** — Pressing Escape navigates the active pane to its parent directory.
- **Deselect on Escape** — Pressing Escape clears the current selection before navigating up (both browse and commander modes).
- **Deselect on void click** — Clicking an empty gap in the grid, justified, or list view clears the selection.
- **Justified grid not resizing after info panel close** — Closing the info panel now immediately relays out the justified grid to fill the full available space.
- **Info panel in fullscreen mode** — The info panel (I key) now works in full UI-hidden mode (H key).
- **Map zoom controls** — The location map now has +/− zoom buttons for reliable zooming across all input methods.
- **HEIF date extraction** — Background EXIF date extraction now handles HEIF/HEIC/HIF files via embedded EXIF fallback, fixing missing dates when sorting by date.

## [0.3.1] - 2026-03-06

### Fixed

- **Map "Open" button** — The location map's "Open" button now links to OpenStreetMap instead of OpenFreeMap, which has no map viewer UI.
- **Map attribution clutter** — The location map's attribution text now starts collapsed, showing only the info icon. Click to expand.
- **Sticky browse header** — Breadcrumb navigation, View button, and image count bar now remain fixed at the top of the browse view instead of scrolling away with the content.
- **Viewer not closing on tab switch** — Switching tabs (File Manager, Waste Bin) while viewing an image now properly closes the viewer before transitioning.
- **Waste bin thumbnail distortion** — Waste bin thumbnails now use the same `onload` handler and size parameter as the browse grid, fixing distorted aspect ratios and low-quality previews.

## [0.3.0] - 2026-03-04

### Added

- **Location map** — Photos with GPS EXIF data now show an interactive map in the Info panel's Location section, powered by OpenFreeMap and MapLibre GL JS. Includes 2D/3D view switching and a link to open the location on OpenStreetMap.
- **High-quality thumbnails** — New "Thumbnails" setting (Standard / High) in the Settings menu. High mode generates thumbnails at the actual display size × device pixel ratio using bicubic resampling, producing visibly sharper thumbnails on retina displays. Standard mode preserves the fast EXIF thumbnail behavior.

### Changed

- **Improved thumbnail resize quality** — Thumbnail generation now uses bicubic (Catmull-Rom) interpolation instead of nearest-neighbor, and JPEG quality is bumped from 80 to 85.
- **Architecture documentation** — Added ADR-0011 (scan cache and deferred EXIF), ADR-0012 (client-side settings via localStorage), ADR-0013 (MapLibre GL for location maps), ADR-0014 (thumbnail quality tiers). Updated arc42 to reflect current caching, performance, and settings architecture. Updated ADR-0005 to reflect removal of confirmation dialogs.

## [0.2.0] - 2026-03-02

### Changed

- **Copy/move without confirmation** — Copy (F5) and Move (F6) in File Manager mode now execute immediately without a confirmation dialog, reducing friction during photo culling workflows.
- **Clearer deletion mark visual** — Images marked for deletion now show a dark semi-transparent overlay with a waste bin icon instead of the previous subtle opacity reduction, making the deletion state immediately obvious.
- **File Manager default layout** — Left pane now defaults to grid view and right pane to list view, with a 60/40 width split favoring the left pane for a better photo culling workflow.

### Fixed

- **Marking for deletion no longer causes grid jump** — Marking or unmarking images for deletion in browse mode now toggles classes in-place instead of re-rendering the entire container, preserving scroll position across grid, justified, and list views.
- **Scroll position preserved** — Closing the fullscreen viewer and reloading a pane after copy/move now restore the browse grid to the same scroll position instead of jumping to the top. Works across grid, justified, and list views.
- **Mode switching preserves state** — Browse and File Manager views are created once and hidden/shown on mode switch instead of being destroyed and rebuilt. Scroll position, loaded thumbnails, selections, and folder state are all preserved. File Manager opens both panes in the folder you were browsing; switching back restores the active pane's folder.
- **Uniform File Manager button widths** — Copy, Move, and Delete buttons in the File Manager center column now stretch to equal width instead of sizing to their label.

### Added

- **Justified layout** — New default browse view that scales images to fill each row edge-to-edge while preserving aspect ratios, with 1px gaps between photos. Directories render in the standard grid style above the justified images. Available in the View menu alongside Grid and List. Layout reflows on window resize. Similar to Flickr or Google Photos.

## [0.1.1] - 2026-02-28

### Added

- **`UNTERLUMEN_ROOT_PATH` environment variable** — set this to restrict navigation to a specific directory. When set, the server starts in that directory and users cannot navigate above it. Useful for self-hosted or kiosk deployments where the photo library should be confined.
- **`UNTERLUMEN_PORT` and `UNTERLUMEN_BIND` environment variables** — configure the HTTP port and bind address without CLI flags. CLI flags (`-port`, `-bind`) take precedence when provided.
- **Home directory default** — when started without arguments and without `UNTERLUMEN_ROOT_PATH`, the server now starts in the user's home directory instead of the current working directory.
- **Unrestricted navigation for cmdline arg** — when a directory is passed as a command-line argument, navigation is no longer restricted to that directory; users can navigate freely up to the filesystem root.

### Fixed

- **Viewer gap when UI hidden** — pressing H to hide the header no longer leaves a blank 48 px gap at the bottom of the screen; `#app` now expands to full viewport height when the header is hidden.

### Changed

- **Keyboard shortcuts** — `Escape` now handles navigation/dismissal (go up directory, close viewer). `Backspace` (⌫) now marks selected files for the waste bin in browse/commander mode and marks the current image for deletion in viewer mode. `Delete` (⌦) continues to work as a second shortcut for deletion. This makes culling more ergonomic on Mac laptops where Fn+⌫ was previously required for the most common action.
- **Keyboard-first culling** — Backspace, Delete, and Cmd/Ctrl+D now mark the **focused** image for deletion when nothing is selected. Navigate with arrow keys and press Backspace to mark without needing to select first.

## [0.1.0] - 2026-02-28

### Added

- **Directory browsing** — Grid and list views for photo directories with breadcrumb navigation.
- **Single image viewer** — Full-screen image display with arrow key prev/next, Escape to close.
- **Commander mode** — Dual-pane Norton Commander-style layout for copy/move between directories.
- **Thumbnail serving** — EXIF embedded thumbnail extraction with fallback server-side resize.
- **HEIF/HEIC/HIF support** — On-the-fly conversion to JPEG via ffmpeg.
- **HEIF/ffmpeg availability warning** — Dismissible banner when a directory contains HEIF files but ffmpeg is missing or lacks HEVC decoder support.
- **Sorting** — By name or date, ascending or descending; directories always sorted first.
- **Single-click selection** — Clicking an image selects it (with orange highlight), clearing any previous selection.
- **Multi-select** — Ctrl/Cmd+click to toggle, Shift+click for range selection.
- **Path traversal protection** — All API paths validated to stay within the configured root directory.
- **`.hif` extension support** — Fujifilm HEIF variant recognized alongside `.heif` and `.heic`.
- **Waste bin** — Mark unwanted photos for deletion, review them in a dedicated Marked for Deletion view, then restore or permanently delete. Non-destructive by default: files remain on disk until confirmed. Accessible as a third mode alongside Browse and Commander, with a count badge in the header.
- **Delete endpoint** — `POST /api/delete` removes files from disk, following the same pattern as copy/move with per-file results.
- **Delete in Commander** — Delete button alongside Copy/Move marks selected files for the waste bin.
- **Delete in Viewer** — Delete button in the viewer toolbar marks the current image and advances to the next.
- **Delete key** — Pressing Delete in Browse mode or the Viewer marks selected/current files for deletion.
- **Sort by size** — File size is now available as a sort option alongside Name and Date.
- **EXIF orientation support** — Photos taken in portrait mode (or other non-standard orientations) now display correctly. Thumbnails are rotated server-side; full-size images use CSS `image-orientation: from-image`. All 8 EXIF orientation values are handled.
- **HEIF orientation support** — Portrait HEIF/HIF files now display correctly. The `irot` (image rotation) box in the HEIF container is parsed and applied during conversion, since `sips`/`ffmpeg` do not apply it automatically.
- **Info panel** — Collapsible right-side panel showing file metadata and EXIF data (camera, exposure, dates, GPS location). Toggle with the `I` key or the info icon. New `GET /api/info` endpoint provides full EXIF extraction. Sections are collapsible (click to toggle, state remembered per session). Supports HEIF/HEIC/HIF files by scanning the ISOBMFF container for embedded EXIF data. Now available in the fullscreen viewer with dark theme styling — toggle via toolbar button or `I` key, panel updates automatically when navigating between images.
- **Grid keyboard navigation** — Arrow keys move a visual focus indicator through grid and list views. Up/Down jump by the current column count; Left/Right step linearly. Enter activates the focused item (navigates into a folder or opens the fullscreen viewer). Space toggles selection of the focused image without moving focus. Focus resets to the first item on directory load and syncs with mouse clicks.
- **Header logo** — The Unterlumen logo is now displayed inline to the left of the app title in the header.
- **Status bar** — Image count and selection count shown in the controls row of every Browse and Commander pane (e.g. "12 images · 3 selected"). Updates live on selection changes.
- **Keyboard shortcuts** — Comprehensive keyboard shortcut set across all views:
  - **Cmd/Ctrl+1/2/3** — switch to Browse & Cull, File Manager, or Marked for Deletion. Mode buttons show tooltips with platform-appropriate hints (⌘ on Mac, Ctrl+ elsewhere).
  - **Cmd/Ctrl+A** — select all files in the current Browse pane, active Commander pane, or Marked for Deletion.
  - **Cmd/Ctrl+D** — mark selected files for deletion (Browse & Commander); prevents browser bookmark default.
  - **F5 / F6** — copy / move selected files in Commander. Buttons show F5/F6 tooltips on hover.
  - **Arrow keys, Escape, Backspace, Tab** — navigation in viewer and commander pane switch.
- **Dark mode & Settings menu** — A Settings button (gear icon) appears in the header next to the mode-switcher. Clicking it opens a dropdown with a Light / Auto / Dark theme toggle. Auto follows the OS `prefers-color-scheme` setting and updates in real time. The selection is persisted in `localStorage`. Theme is applied before CSS paints to prevent flash of wrong theme.
- Press `H` to toggle interface visibility (header, info panel, viewer toolbar) for distraction-free photo viewing. State persists across reloads. A "Hide Interface (H)" button is also available in the Settings menu.
- **Commander copy/move** — if a folder is focused in the target pane, copy/move operations use that folder as the destination instead of the pane's current directory.
- **Resizable Commander panes** — a drag handle between the left pane and the center action buttons allows free resizing of the two panes. The split ratio persists across sessions via `localStorage`.
- **Fujifilm film simulation** — The info panel now shows the film simulation (e.g. Classic Chrome, Acros, Velvia) in the Camera section for Fujifilm images.
- **Loading spinner for folder navigation** — A spinner appears in the content area while the backend scans a directory, giving immediate feedback during slow EXIF extraction on large folders.
- **In-memory scan cache** — Repeat visits to a folder load instantly from an in-memory cache. Cache is invalidated automatically when files are copied, moved, or deleted, or when the directory modification time changes.
- **Deferred EXIF extraction** — Directory listings return immediately using file modification times. EXIF dates are extracted in a background goroutine and delivered to the frontend via a new `GET /api/browse/dates` polling endpoint. If sorting by date, the grid re-sorts automatically when EXIF dates arrive.
- **Chunked rendering** — Grid and list views render in batches of 50 items. Additional batches load on scroll via IntersectionObserver, keeping DOM size small for large folders. Keyboard navigation past the rendered range triggers on-demand rendering.

### Changed

- **Renamed project** — "iseefourlights" is now "Unterlumen". Binary, module path, cache directory, UI title, and all documentation updated.
- **Grid/List toggle moved to View menu** — The layout toggle (Grid/List) is now inside the View popup menu under a "Layout" section, decluttering the controls bar.
- **Larger controls** — Increased button padding and font sizes across all modes for better click targets on modern displays.
- **Bold active state** — Active mode tab and buttons now render in semi-bold (600) for clearer state indication.
- **File Manager icons** — Copy, Move, and Delete buttons in File Manager mode now include stroke-only SVG icons.
- **Renamed modes** — "Browse" is now "Browse & Cull"; "Commander" is now "File Manager".
- **Header name** — Header and browser tab title now show "Unterlumen".
- **View popup menu** — Moved sort controls and Names toggle from the toolbar into a "View" popup menu, decluttering the controls bar. Grid/List toggle remains inline.
- **Visual redesign** — Complete UI overhaul following Dieter Rams' ten principles of good design, inspired by Braun products (1961–1995). Light warm palette, functional orange accents, Helvetica-style typography, 8px grid spacing, minimal chrome.
- **Filenames hidden by default** — Grid view shows only the image. A "Names" toggle in the controls bar reveals filenames when needed. Directory names and list view are unaffected.
- **Correct aspect ratios** — Grid thumbnails render at their natural aspect ratio (no fixed height, no cropping). Landscape and portrait images are visually distinct.
- **Disk cache for HEIF conversions** — Converted JPEG data from HEIF files is cached in the OS temp directory (`os.TempDir()/unterlumen-cache`). Cache keys include file path, modification time, and purpose (full/preview). Works portably across Linux, macOS, and Windows.
- **HEIF extraction prefers embedded JPEG** — Full-size and thumbnail extraction now prefer the largest embedded JPEG preview via stream copy (instant) over HEVC tile grid decoding. Falls back to HEVC decode for simple HEIF files without previews.
- **Viewer preserves grid state** — Opening the full-screen viewer no longer destroys the browse/commander DOM. The grid is hidden while viewing and restored instantly on close, avoiding re-fetching all thumbnails.

### Fixed

- **EXIF thumbnail aspect ratio validation** — Embedded EXIF thumbnails that don't match the actual image aspect ratio (e.g., cameras storing a full-sensor 4:3 thumbnail for a 1:1 or 16:9 crop) are now rejected, falling through to server-side thumbnail generation with the correct aspect ratio.
- **HEIF/HIF fullscreen rendering** — HIF files without an embedded full-resolution JPEG preview (only a 160x120 thumbnail) now render correctly in fullscreen. Added macOS `sips` as a fallback converter before the ffmpeg HEVC decode path, which correctly assembles multi-tile grids. Cache keys bumped to invalidate previously cached quarter-images.
- **Fixed HEIF/HIF rendering** — Multi-tile HEIF files (Fujifilm HIF) now render the full assembled image instead of a single tile. Thumbnails use the embedded JPEG preview for speed. Full-size view decodes the complete tile grid.
- **Fixed image caching** — Changed `Cache-Control` from `max-age=3600` to `no-cache` on thumbnail and image endpoints. Prevents stale (cropped) images from being served from browser cache after a server update.
- **Info panel focus tracking** — The info panel now reliably shows metadata for the focused image in both grid and list view. It updates on keyboard navigation (arrow keys), mouse clicks, and directory changes. Pressing `I` to open the panel immediately loads info for the currently focused item.
- **Duplicate path on repeated folder click** — Rapidly double-clicking a folder (e.g. over a slow NAS connection) no longer produces invalid paths like `/pics/large/large`. A loading guard prevents navigation while a browse request is in flight.
