import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useNavigate } from "react-router-dom";
import {
  LayoutGrid,
  Plus,
  Settings as SettingsIcon,
  FileCode2,
  BookOpen,
} from "lucide-react";
import { useEffect, useState } from "react";
import { listNotebooks } from "@/lib/api";

export default function CommandPalette({ open, onOpenChange }) {
  const navigate = useNavigate();
  const [notebooks, setNotebooks] = useState([]);

  useEffect(() => {
    if (open) {
      listNotebooks().then(setNotebooks).catch(() => {});
    }
  }, [open]);

  const go = (path) => {
    onOpenChange(false);
    setTimeout(() => navigate(path), 50);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        data-testid="command-palette-input"
        placeholder="Search notebooks, jump to pages…"
      />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandGroup heading="Navigation">
          <CommandItem onSelect={() => go("/")}>
            <LayoutGrid className="mr-2 h-4 w-4" />
            <span>All Notebooks</span>
          </CommandItem>
          <CommandItem onSelect={() => go("/docs")}>
            <FileCode2 className="mr-2 h-4 w-4" />
            <span>Developer Documentation</span>
          </CommandItem>
          <CommandItem onSelect={() => go("/settings")}>
            <SettingsIcon className="mr-2 h-4 w-4" />
            <span>Settings</span>
          </CommandItem>
        </CommandGroup>
        {notebooks.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Your notebooks">
              {notebooks.slice(0, 8).map((nb) => (
                <CommandItem
                  key={nb.id}
                  onSelect={() => go(`/notebook/${nb.id}`)}
                >
                  <span className="mr-2 text-base">{nb.emoji || "📓"}</span>
                  <span className="truncate">{nb.title}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
