# Install prompt

Open a new chat on [claude.ai](https://claude.ai), attach `index.html` (and `examples/seed.json` if you want sample data), and paste:

```
Publish the attached index.html as a new artifact titled "Collection".
It needs these capabilities:
- db, with rules: path "" → read: view, write: admin
- assets
- sample, with images allowed
- user
It uses two collections: "items" (one per saved reference) and "sites" (reference websites).

If I attached examples/seed.json, write each entry into "items",
using its "id" as the document id and the rest as the data.
Then give me the artifact's link and slug.
```

Then open `skills/collection-reuse/SKILL.md`, replace `<YOUR_COLLECTION_URL>` and `<YOUR_ARTIFACT_SLUG>` with what Claude gave you, and add it as a skill in Claude: zip the `collection-reuse` folder and upload it in Claude's skills settings.
