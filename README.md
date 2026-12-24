# 🔗 URL Formatter for Obsidian

Automatically transforms messy URLs into clean, readable Markdown links when you paste them into [Obsidian](https://obsidian.md/).



## 📖 Overview

**URL Formatter** helps you maintain clean and organized notes by automatically converting long, complex URLs into concise Markdown links based on customizable patterns.

### 💡 The Problem

Constantly pasting long URLs like this into your daily notes:
```
https://your-company.atlassian.net/browse/PROJ-12345
```

### ✨ The Solution

This plugin automatically formats them into clean links:
```markdown
[PROJ-12345](https://your-company.atlassian.net/browse/PROJ-12345)
```

Or even:
```markdown
[Jira: PROJ-12345 (your-company)](https://your-company.atlassian.net/browse/PROJ-12345)
```

> [!TIP]
> Perfect for anyone who frequently pastes URLs containing meaningful identifiers (like Jira tickets, blog posts, documentation pages) into their vault!



## How formatting works

In **Settings → URL Formatter**, add a pattern and enter a regular expression and an output format. Use `$0` for the entire regex match and `$1`, `$2`, etc. for capture groups. The destination keeps the full URL even if the regex matches only part of it.

- **Test with a sample URL** shows a live preview for that pattern, even when disabled. The sample is never saved.
- The first enabled pattern that matches wins. Use the toggle beside a pattern to disable it without deleting it.
- Paste a single absolute URL. Surrounding whitespace is trimmed. For spaces inside the URL, use `%20`. Multiple URLs, URLs mixed with notes, and unmatched text use Obsidian’s normal paste behavior.
- With multiple cursors or selections, the same formatted link is inserted at each one.

## 🎯 Usage Examples

Here are practical examples showing how to configure patterns and their outputs:

### Example 1: Jira Ticket Formatting

| Setting | Value |
|---------|-------|
| **Pattern Name** | My Jira Tickets |
| **Regular Expression** | `https:\/\/yourcompany\.atlassian\.net\/browse\/([A-Z0-9-]+)` |
| **Output Format** | `$1` |

**Input:**
```
https://yourcompany.atlassian.net/browse/PROJ-4567
```

**Output:**
```markdown
[PROJ-4567](https://yourcompany.atlassian.net/browse/PROJ-4567)
```

---

### Example 2: Blog Posts with Year & Slug

| Setting | Value |
|---------|-------|
| **Pattern Name** | My Blog Posts |
| **Regular Expression** | `https:\/\/www\.example\.com\/blog\/(\d{4})\/([a-zA-Z0-9_-]+)` |
| **Output Format** | `Blog ($1): $2` |

**Input:**
```
https://www.example.com/blog/2023/my-awesome-article
```

**Output:**
```markdown
[Blog (2023): my-awesome-article](https://www.example.com/blog/2023/my-awesome-article)
```

---

### Example 3: Documentation Pages

| Setting | Value |
|---------|-------|
| **Pattern Name** | Specific Docs Page |
| **Regular Expression** | `https:\/\/docs\.mycompany\.com\/pages\/([a-z0-9-]+)` |
| **Output Format** | `Docs: $1` |

**Input:**
```
https://docs.mycompany.com/pages/getting-started
```

**Output:**
```markdown
[Docs: getting-started](https://docs.mycompany.com/pages/getting-started)
```



### Format captured text

Expand **Format captured text** under a pattern to clean up the link label. These optional settings apply to `$0` and each capture group before insertion. The original URL and any text you type directly into the output format stay unchanged.

1. Enable **Decode URL escapes** to turn `%27` into an apostrophe and `%20` into a space. If a capture contains malformed encoding, it stays encoded.
2. Set **Characters to replace** to `-_` to replace every hyphen and underscore. Each character is literal.
3. **Replace each with** defaults to a single space. Enter custom text or clear the field to delete those characters.

For the Jira example, set **Characters to replace** to `-` to display `PROJ 4567`. For a blog slug like `John%27s-first_post`, enable decoding and enter `-_` to display `John's first post`. Make sure the regex captures the encoded characters, for example `https://www\.example\.com/blog/([^/?#]+)`.

## ☕ Support

Coffee is life and it sure helps me keep going!

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20A%20Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/snoeckie)


