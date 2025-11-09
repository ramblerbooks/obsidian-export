import { Plugin, Notice, Menu, TAbstractFile, TFile, TFolder } from "obsidian";

export default class ExportSelectedPlugin extends Plugin {
  onload() {
    // === SINGLE FILE / FOLDER CONTEXT MENU ===
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu: Menu, file: TAbstractFile, source: string, leaf?: any) => {
        if (source !== "file-explorer-context-menu") return;

        // Show only on folders or single Markdown files
        if (file instanceof TFolder || (file instanceof TFile && file.extension.toLowerCase() === "md")) {
          const files = file instanceof TFolder
            ? this.collectMarkdownFiles(file)
            : [file];

          if (files.length === 0) return;

          menu.addItem((item) =>
            item
              .setTitle(`Export ${files.length} file(s) as one text file`)
              .setIcon("document")
              .onClick(() => this.exportFiles(files))
          );
        }
      })
    );

    // === MULTI-SELECTION CONTEXT MENU ===
    this.registerEvent(
      this.app.workspace.on("files-menu", (menu: Menu, files: TAbstractFile[], source: string, leaf?: any) => {
        console.log("Multi-select menu triggered", source, files.length, leaf);

        if (source !== "file-explorer-context-menu") return;

        const mdFiles: TFile[] = [];

        const collect = (f: TAbstractFile) => {
          if (f instanceof TFile && f.extension.toLowerCase() === "md") {
            mdFiles.push(f);
          } else if (f instanceof TFolder) {
            mdFiles.push(...this.collectMarkdownFiles(f));
          }
        };

        files.forEach(collect);

        // Dedupe by path
        const unique = Array.from(new Map(mdFiles.map(f => [f.path, f])).values());

        console.log("Filtered MD files:", unique.length);

        if (unique.length === 0) return;

        menu.addItem((item) =>
          item
            .setTitle(`Export ${unique.length} selected files as one text file`)
            .setIcon("document")
            .onClick(() => this.exportFiles(unique))
        );
      })
    );
  }

  private collectMarkdownFiles(folder: TFolder): TFile[] {
    const files: TFile[] = [];
    const walk = (f: TAbstractFile): void => {
      if (f instanceof TFile && f.extension.toLowerCase() === "md") {
        files.push(f);
      } else if (f instanceof TFolder) {
        f.children.forEach(walk);
      }
    };
    walk(folder);
    return files;
  }

  private async exportFiles(files: TFile[]) {
    const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));

    let content = "";
    for (const file of sorted) {
      const text = await this.app.vault.read(file);
      content += `\n\n--- ${file.path} ---\n\n${text}`;
    }

    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: `exported-${sorted.length}-files.txt`,
        types: [
          { description: "Text File", accept: { "text/plain": [".txt"] } },
          { description: "Markdown File", accept: { "text/markdown": [".md"] } },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(content.trimStart());
      await writable.close();
      new Notice(`Exported ${sorted.length} file(s)!`);
    } catch (err: any) {
      if (err.name !== "AbortError") {
        console.error(err);
        new Notice("Export failed.");
      }
    }
  }
}