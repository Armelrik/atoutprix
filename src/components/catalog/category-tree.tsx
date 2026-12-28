"use client";
import { useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { CategoryNode } from "@/features/catalog/taxonomy";

const products = (n: number) => `${n} produit${n > 1 ? "s" : ""}`;
const row =
  "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary";

/** Catégories qui s'ouvrent niveau par niveau. Un seul rayon est déjà ouvert. */
export function CategoryTree({
  categories,
  onSelect,
}: {
  categories: CategoryNode[];
  onSelect: (slug: string) => void;
}) {
  return (
    <ul aria-label="Catégories" className="space-y-2">
      {categories.map((node, i) => (
        <li key={node.slug} className="rounded-xl border border-border p-1">
          <Branch node={node} open={i === 0} onSelect={onSelect} />
        </li>
      ))}
    </ul>
  );
}

function Branch({
  node,
  open: initial = false,
  onSelect,
}: {
  node: CategoryNode;
  open?: boolean;
  onSelect: (slug: string) => void;
}) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  const count = (
    <span className="ml-auto shrink-0 text-xs text-muted-foreground">
      {products(node.count)}
    </span>
  );
  // Une seule sous-catégorie qui contient tout n'apporte aucun choix.
  const [only] = node.children;
  if (!only || (node.children.length === 1 && only.count === node.count))
    return (
      <button type="button" className={row} onClick={() => onSelect(node.slug)}>
        <span className="size-4 shrink-0" />
        <span className="font-medium">{node.name}</span>
        {count}
      </button>
    );
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        className={row}
        onClick={() => setOpen(!open)}
      >
        <ChevronRight
          size={16}
          aria-hidden
          className={`shrink-0 text-primary transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
        />
        <span className="font-semibold">{node.name}</span>
        {count}
      </button>
      <ul
        id={id}
        hidden={!open}
        className="ml-4 border-l border-border pl-2"
        aria-label={node.name}
      >
        {node.children.map((child) => (
          <li key={child.slug}>
            <Branch node={child} onSelect={onSelect} />
          </li>
        ))}
        <li>
          <button
            type="button"
            className={`${row} text-sm font-semibold text-primary`}
            onClick={() => onSelect(node.slug)}
          >
            <span className="size-4 shrink-0" />
            Tout voir : {node.name}
          </button>
        </li>
      </ul>
    </>
  );
}
