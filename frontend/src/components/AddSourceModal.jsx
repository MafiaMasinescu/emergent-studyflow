import { useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Upload,
  Link2,
  Type,
  FileText,
  Youtube,
  Globe,
  Sparkles,
  Loader2,
} from "lucide-react";
import { addSource, uploadSource } from "@/lib/api";
import { toast } from "sonner";

const EMOJI_BY_TYPE = {
  pdf: "📄",
  text: "📝",
  url: "🌐",
  website: "🌐",
  youtube: "🎥",
  markdown: "📑",
};

export default function AddSourceModal({ notebookId, open, onOpenChange, onAdded }) {
  const [text, setText] = useState("");
  const [textName, setTextName] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);

  const close = () => {
    setText("");
    setTextName("");
    setUrl("");
    onOpenChange(false);
  };

  const submit = async (payload) => {
    setBusy(true);
    try {
      const src = await addSource(notebookId, payload);
      toast.success("Source added", {
        description: `${EMOJI_BY_TYPE[src.type] || "📄"} ${src.name} · ${src.chunk_count} chunks`,
      });
      onAdded?.(src);
      close();
    } catch (e) {
      toast.error("Failed to add source");
    } finally {
      setBusy(false);
    }
  };

  const handleFiles = async (files) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      for (const file of files) {
        const src = await uploadSource(notebookId, file);
        toast.success(`Indexed ${src.name}`, {
          description: `${src.chunk_count} chunk${src.chunk_count === 1 ? "" : "s"} · ${src.size_kb} KB`,
        });
        onAdded?.(src);
      }
      close();
    } catch (e) {
      const msg = e?.response?.data?.detail || e.message || "Upload failed";
      toast.error("Upload failed", { description: msg });
    } finally {
      setBusy(false);
    }
  };

  const submitText = () => {
    if (!text.trim()) {
      toast.error("Paste some text first");
      return;
    }
    submit({
      name: textName.trim() || "Pasted text",
      type: "text",
      content: text,
    });
  };

  const submitUrl = (type = "url") => {
    if (!url.trim()) {
      toast.error("Enter a URL");
      return;
    }
    submit({
      name: url.replace(/^https?:\/\//, "").slice(0, 80),
      type,
      url,
      content: `[Reference URL] ${url}\n\n(Web fetch coming in iteration 3 — for now this acts as a bookmark within the notebook.)`,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="add-source-modal"
        className="max-w-2xl sf-glass border-white/10 text-white"
      >
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Sparkles className="w-5 h-5 sf-accent-text" />
            Add sources
          </DialogTitle>
          <DialogDescription className="text-zinc-400">
            Drop a PDF, paste text, or link a URL. Everything is chunked and
            indexed for grounded chat.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="upload" className="mt-2">
          <TabsList className="bg-white/5 border border-white/10">
            <TabsTrigger value="upload" data-testid="tab-upload">
              <Upload className="w-4 h-4 mr-1.5" /> Upload
            </TabsTrigger>
            <TabsTrigger value="link" data-testid="tab-link">
              <Link2 className="w-4 h-4 mr-1.5" /> Link
            </TabsTrigger>
            <TabsTrigger value="text" data-testid="tab-text">
              <Type className="w-4 h-4 mr-1.5" /> Paste text
            </TabsTrigger>
          </TabsList>

          <TabsContent value="upload" className="mt-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFiles(Array.from(e.dataTransfer.files || []));
              }}
              data-testid="upload-dropzone"
              className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors cursor-pointer ${
                dragOver
                  ? "border-[#B4FF00] bg-[#B4FF00]/5"
                  : "border-white/15 hover:border-[#B4FF00]/50"
              }`}
              onClick={() => fileRef.current?.click()}
            >
              <input
                ref={fileRef}
                type="file"
                hidden
                multiple
                accept=".pdf,.txt,.md,.markdown,.json,.csv"
                data-testid="file-input"
                onChange={(e) => handleFiles(Array.from(e.target.files || []))}
              />
              {busy ? (
                <Loader2 className="w-7 h-7 mx-auto sf-accent-text animate-spin" />
              ) : (
                <Upload className="w-8 h-8 mx-auto text-zinc-400 mb-3" />
              )}
              <p className="text-sm text-zinc-300 font-medium">
                Drop files here or click to browse
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                PDF, TXT, MD, JSON — up to 25MB. Parsed and indexed locally.
              </p>
            </div>
          </TabsContent>

          <TabsContent value="link" className="mt-4 space-y-3">
            <Input
              data-testid="source-url-input"
              placeholder="https://example.com/article  or  youtube.com/watch?v=…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="bg-white/5 border-white/10 focus-visible:ring-[#B4FF00]/50 text-white"
            />
            <div className="flex gap-2">
              <Button
                data-testid="add-website-btn"
                disabled={busy}
                onClick={() => submitUrl("website")}
                className="sf-btn-accent"
              >
                <Globe className="w-4 h-4 mr-1.5" /> Add website
              </Button>
              <Button
                data-testid="add-youtube-btn"
                disabled={busy}
                onClick={() => submitUrl("youtube")}
                variant="outline"
                className="border-white/10 bg-white/5 hover:bg-white/10"
              >
                <Youtube className="w-4 h-4 mr-1.5" /> Add YouTube
              </Button>
            </div>
            <p className="text-[11px] text-zinc-500">
              Web pages are fetched server-side, cleaned, and indexed for
              grounded chat. YouTube transcript fetching ships in iteration 4.
            </p>
          </TabsContent>

          <TabsContent value="text" className="mt-4 space-y-3">
            <Input
              data-testid="source-text-title"
              placeholder="Title (optional)"
              value={textName}
              onChange={(e) => setTextName(e.target.value)}
              className="bg-white/5 border-white/10 focus-visible:ring-[#B4FF00]/50 text-white"
            />
            <Textarea
              data-testid="source-text-content"
              placeholder="Paste any text — lecture notes, articles, summaries…"
              rows={8}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="bg-white/5 border-white/10 focus-visible:ring-[#B4FF00]/50 text-white resize-none"
            />
            <Button
              data-testid="add-text-source-btn"
              disabled={busy}
              onClick={submitText}
              className="sf-btn-accent"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Type className="w-4 h-4 mr-1.5" />
              )}
              Add as source
            </Button>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
