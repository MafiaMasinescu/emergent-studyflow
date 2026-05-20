import { useState } from "react";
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
} from "lucide-react";
import { addSource } from "@/lib/api";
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
        description: `${EMOJI_BY_TYPE[src.type] || "📄"} ${src.name}`,
      });
      onAdded?.(src);
      close();
    } catch (e) {
      toast.error("Failed to add source");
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
    });
  };

  const mockFileUpload = (name, type = "pdf") => {
    submit({
      name,
      type,
      content: `Mock content extracted from ${name}. In production, this would be the parsed text from the uploaded file.`,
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
            Sources let StudyFlow ground its answers in the materials you trust.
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
            <div className="border-2 border-dashed border-white/15 hover:border-[#B4FF00]/50 rounded-xl p-10 text-center transition-colors">
              <Upload className="w-8 h-8 mx-auto text-zinc-400 mb-3" />
              <p className="text-sm text-zinc-300 font-medium">
                Drop a file here or pick a sample
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                PDF, TXT, MD — up to 50MB (mock for now)
              </p>
              <div className="flex flex-wrap gap-2 justify-center mt-5">
                {[
                  ["Intro_to_RAG.pdf", "pdf"],
                  ["Active_Recall.pdf", "pdf"],
                  ["Lecture_Notes.md", "markdown"],
                  ["Syllabus.txt", "text"],
                ].map(([name, type]) => (
                  <Button
                    key={name}
                    data-testid={`sample-source-${name}`}
                    disabled={busy}
                    variant="outline"
                    size="sm"
                    onClick={() => mockFileUpload(name, type)}
                    className="bg-white/5 border-white/10 hover:bg-[#B4FF00]/10 hover:border-[#B4FF00]/40 hover:text-[#B4FF00]"
                  >
                    <FileText className="w-3.5 h-3.5 mr-1.5" />
                    {name}
                  </Button>
                ))}
              </div>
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
              <Type className="w-4 h-4 mr-1.5" /> Add as source
            </Button>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
