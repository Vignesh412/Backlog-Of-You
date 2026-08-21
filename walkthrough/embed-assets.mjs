import { readFile, writeFile } from "node:fs/promises";

const root = new URL("./", import.meta.url);
let html = await readFile(new URL("walkthrough.source", root), "utf8");
const images = {
  __IMG_IMPORT__: "import.png",
  __IMG_INTENTIONS__: "intentions.png",
  __IMG_OVERVIEW__: "overview.png",
  __IMG_EVIDENCE__: "evidence.png",
  __IMG_NEXT__: "next-steps.png",
  __IMG_MODAL__: "create-modal.png",
  __IMG_COMPLETE__: "complete.png",
  __IMG_CLOSED__: "closed.png",
};

for (const [placeholder, filename] of Object.entries(images)) {
  const bytes = await readFile(new URL(`captures/${filename}`, root));
  html = html.replaceAll(
    placeholder,
    `data:image/jpeg;base64,${bytes.toString("base64")}`,
  );
}

await writeFile(new URL("the-backlog-of-you-walkthrough.html", root), html);
