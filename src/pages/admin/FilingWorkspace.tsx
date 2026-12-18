import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Alert, Box, Button, ButtonBase, Dialog, DialogContent, DialogTitle, FormHelperText, IconButton, Paper, Stack, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import OpenInFullRoundedIcon from "@mui/icons-material/OpenInFullRounded";
import { Workspace, WorkspaceHeader } from "../../components/admin/AdminPrimitives";
import AdminSiteSelector from "../../components/admin/AdminSiteSelector";
import { resolvePageCatalog } from "../../domain/pageCatalog";
import { canonicalSiteKey } from "../../domain/siteIdentity.mjs";
import { useServiceData } from "../../hooks/useServiceData";
import { readLibraryCatalog, type LibraryCatalog } from "../../services/libraryCatalogService";

// Captures are filed by Site key, catalog page ID and state. The catalog owns page names and order.
const screenshotUrls = import.meta.glob<string>("./filing/screenshots/*/*/*.webp", { eager: true, import: "default", query: "?url" });
const capturedSites = new Set(Object.keys(screenshotUrls).map(path => path.split("/")[3]));
const states = [
  { id: "page", label: "Screenshot" },
  { id: "unfilled", label: "Unfilled" },
  { id: "filled", label: "Filled example" },
  { id: "screen-1", label: "Screen 1" },
  { id: "screen-2", label: "Screen 2" },
];

function getFilingPages(data: LibraryCatalog["data"], siteId: string) {
  if (!data.sites.some(site => site.key === siteId)) return [];
  const pages = resolvePageCatalog(data, siteId).filter(({ enabled, definition }) => enabled && definition.type !== "internal");
  return pages.map(({ key, definition }) => ({
    key,
    name: definition.displayName ?? key,
    screenshots: states.flatMap(({ id, label }) => {
      const url = screenshotUrls[`./filing/screenshots/${siteId}/${key}/${id}.webp`];
      return url ? [{ id, label, url }] : [];
    }),
  }));
}

async function encodeScreenshotPng(source: Blob) {
  const image = await createImageBitmap(source);
  const canvas = document.createElement("canvas");
  try {
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Screenshot rendering is unavailable");
    context.drawImage(image, 0, 0);
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("Screenshot could not be encoded as PNG"));
      }, "image/png");
    });
    return new Uint8Array(await png.arrayBuffer());
  } finally {
    image.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

type ZipTools = typeof import("fflate");
const siteZipName = (siteId: string) => `${siteId}-filing-screenshots.zip`;

async function createSiteZip(siteId: string, zipSync: ZipTools["zipSync"]) {
  const { data } = await readLibraryCatalog(siteId);
  const screenshots = getFilingPages(data, siteId).flatMap(page => page.screenshots.map(screen => ({
    name: screen.id === "page" ? page.key : `${page.key}-${screen.id}`,
    url: screen.url,
  })));
  if (!screenshots.length) return null;
  const numberWidth = Math.max(2, String(screenshots.length).length);
  const sources = await Promise.all(screenshots.map(async ({ name, url }, index) => {
    const response = await fetch(url);
    const mediaType = response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
    if (!response.ok || mediaType !== "image/webp") throw new Error(`Screenshot unavailable: ${name}`);
    const order = String(index + 1).padStart(numberWidth, "0");
    return { filename: `${order}-${name}.png`, image: await response.blob() };
  }));
  // Decode one image at a time so full-size canvases do not compete for memory.
  const entries: [string, Uint8Array][] = [];
  for (const { filename, image } of sources) {
    entries.push([filename, await encodeScreenshotPng(image)]);
  }
  // PNG images are already compressed.
  return zipSync(Object.fromEntries(entries), { level: 0 });
}

async function createAllSitesZip(siteIds: readonly string[], { Zip, ZipPassThrough, zipSync }: ZipTools, onProgress: (siteNumber: number) => void) {
  const parts: Blob[] = [];
  // Keep the outer archive as Blob parts so it does not need one large byte array.
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    parts.push(new Blob([chunk.slice().buffer]));
  });
  for (const [index, siteId] of siteIds.entries()) {
    onProgress(index + 1);
    const bytes = await createSiteZip(siteId, zipSync);
    if (!bytes) throw new Error(`No screenshots available for ${siteId}`);
    const file = new ZipPassThrough(siteZipName(siteId));
    zip.add(file);
    file.push(bytes, true);
  }
  zip.end();
  return new Blob(parts, { type: "application/zip" });
}

type FilingDownloadStatus = { mode: "site" } | { mode: "all"; current: number; total: number };

function FilingDownload({ siteId, visibleSiteIds }: { siteId: string | null; visibleSiteIds: readonly string[] }) {
  const [pending, setPending] = useState<FilingDownloadStatus | null>(null);
  const [error, setError] = useState("");
  const downloadableSites = visibleSiteIds.filter(id => capturedSites.has(id));

  async function download(target: string | null) {
    if (pending || (target ? !downloadableSites.includes(target) : !downloadableSites.length)) return;
    setPending(target ? { mode: "site" } : { mode: "all", current: 1, total: downloadableSites.length });
    setError("");
    try {
      const zipTools = await import("fflate");
      let blob: Blob;
      if (target) {
        const bytes = await createSiteZip(target, zipTools.zipSync);
        if (!bytes) {
          setError("No screenshots are available for this Site yet.");
          return;
        }
        blob = new Blob([bytes.slice().buffer], { type: "application/zip" });
      } else {
        blob = await createAllSitesZip(downloadableSites, zipTools, current => setPending({ mode: "all", current, total: downloadableSites.length }));
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = target ? siteZipName(target) : "all-sites-filing-screenshots.zip";
      link.click();
      window.setTimeout(URL.revokeObjectURL.bind(URL), 1000, url);
    } catch {
      setError("The ZIP could not be downloaded. Try again.");
    } finally {
      setPending(null);
    }
  }

  return <Stack alignItems="flex-end" sx={{ flexShrink: 0, maxWidth: "100%" }}>
    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" justifyContent="flex-end">
      <Button variant="contained" disabled={pending !== null || !siteId || !downloadableSites.includes(siteId)} loading={pending?.mode === "site"}
        onClick={() => { if (siteId) void download(siteId); }}>Download ZIP</Button>
      <Button variant="outlined" disabled={pending !== null || !downloadableSites.length} loading={pending?.mode === "all"}
        onClick={() => void download(null)}>Download All Sites</Button>
    </Stack>
    {pending?.mode === "all" && <FormHelperText role="status">Preparing site {pending.current} of {pending.total}…</FormHelperText>}
    {error && <FormHelperText error role="alert">{error}</FormHelperText>}
  </Stack>;
}

function FilingGallery({ siteId }: { siteId: string }) {
  const { data, error, refresh } = useServiceData(() => readLibraryCatalog(siteId), [siteId]);
  const [preview, setPreview] = useState<{ title: string; url: string } | null>(null);
  if (error) return <Alert severity="error">Prototype pages could not be loaded: {error.message}<Button onClick={refresh}>Retry</Button></Alert>;
  if (!data) return <Typography role="status">Loading prototype pages…</Typography>;
  const pages = getFilingPages(data.data, siteId);
  if (!pages.length) return <Alert severity="info">No screenshots are available for this Site yet.</Alert>;
  return <>
    {pages.map(({ key, name, screenshots }) => <Paper key={key} component="section" aria-labelledby={`filing-${key}`} variant="outlined" sx={{ p: { xs: 1.5, sm: 2 } }}>
        <Typography id={`filing-${key}`} component="h2" variant="h6" sx={{ mb: 1.5 }}>{name}</Typography>
        {screenshots.length ? <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
          {screenshots.map(({ label, url }) => {
            const title = `${name} · ${label}`;
            return <ButtonBase key={label} aria-label={`View ${title}`} onClick={() => setPreview({ title, url })}
              sx={{ display: "block", textAlign: "left", overflow: "hidden", border: 1, borderColor: "divider", borderRadius: 2, "&:hover, &.Mui-focusVisible": { borderColor: "primary.main" }, "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 } }}>
              <Box component="img" src={url} alt="" loading="lazy" decoding="async"
                sx={{ display: "block", width: "100%", aspectRatio: "16 / 10", objectFit: "cover", objectPosition: "top", bgcolor: "grey.100" }} />
              <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ py: 1, px: 1.5, borderTop: 1, borderColor: "divider" }}>
                <Typography component="span" variant="body2" fontWeight={600}>{label}</Typography>
                <OpenInFullRoundedIcon fontSize="small" color="action" />
              </Stack>
            </ButtonBase>;
          })}
        </Box> : <Typography variant="body2" color="text.secondary">No screenshot is available for this page yet.</Typography>}
      </Paper>)}
    <Dialog open={preview !== null} onClose={() => setPreview(null)} aria-labelledby="filing-preview-title" maxWidth="lg" fullWidth>
      <DialogTitle id="filing-preview-title" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        {preview?.title}
        <IconButton aria-label="Close screenshot" onClick={() => setPreview(null)}><CloseRoundedIcon /></IconButton>
      </DialogTitle>
      {preview && <DialogContent dividers sx={{ p: 0 }}>
        <Box component="img" src={preview.url} alt={preview.title} sx={{ display: "block", width: "100%" }} />
      </DialogContent>}
    </Dialog>
  </>;
}

export default function FilingWorkspace() {
  const [search, setSearch] = useSearchParams();
  const site = search.get("site");
  const chooseSite = (siteId: string) => setSearch({ site: siteId });

  return <Workspace>
    <WorkspaceHeader title="Filing" description="Review prototype page screenshots. Filled examples use fictional applicant data." />
    <AdminSiteSelector siteId={site ? canonicalSiteKey(site) : null} onChange={chooseSite} defaultSiteId="asce"
      actions={(siteId, visibleSiteIds) => <FilingDownload siteId={siteId} visibleSiteIds={visibleSiteIds} />}>
      {siteId => capturedSites.has(siteId) ? <FilingGallery key={siteId} siteId={siteId} /> : <Alert severity="info">No screenshots are available for this Site yet.</Alert>}
    </AdminSiteSelector>
  </Workspace>;
}
