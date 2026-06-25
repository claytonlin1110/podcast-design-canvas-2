"use strict";

// Social context review for Podcast Design Canvas (#34).
//
// Turns optional speaker social links from setup into creator-approved names, brands,
// topics, and spelling hints, then applies those hints to captions, titles, callouts,
// and the export summary. DOM-free so the review screen and tests share one source.
(function (global) {
  const CONTEXT_TYPES = ["caption", "title", "callout"];

  function trim(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function titleCase(word) {
    const text = trim(word);
    if (!text) {
      return "";
    }
    return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
  }

  function parseUrl(url) {
    try {
      return new URL(trim(url));
    } catch (err) {
      return null;
    }
  }

  function brandFromWebsite(url) {
    const parsed = parseUrl(url);
    if (!parsed) {
      return "";
    }
    const slug = parsed.hostname.replace(/^www\./i, "").split(".")[0];
    return slug
      .split(/[-_]+/)
      .filter(Boolean)
      .map(titleCase)
      .join(" ");
  }

  function handleFromUrl(url, hostPattern) {
    const parsed = parseUrl(url);
    if (!parsed || !hostPattern.test(parsed.hostname)) {
      return "";
    }
    const segment = parsed.pathname.split("/").filter(Boolean)[0] || "";
    return segment ? `@${segment.replace(/^@/, "")}` : "";
  }

  function topicsFromEpisode(episodeName, role) {
    const words = trim(episodeName)
      .replace(/#\d+/g, "")
      .split(/[\s—–-]+/)
      .map((part) => trim(part))
      .filter((part) => part.length > 2 && !/^\d+$/.test(part));
    const topics = words.slice(0, 3).map(titleCase);
    if (role === "Host" && topics.indexOf("Conversation") < 0) {
      topics.push("Conversation");
    }
    if (/^Guest/.test(role || "") && topics.indexOf("Interview") < 0) {
      topics.push("Interview");
    }
    return topics;
  }

  function uniqueList(items) {
    const seen = new Set();
    const out = [];
    items.forEach((item) => {
      const value = trim(item);
      if (!value) {
        return;
      }
      const key = value.toLowerCase();
      if (seen.has(key)) {
        return;
      }
      seen.add(key);
      out.push(value);
    });
    return out;
  }

  function deriveBrand(speaker) {
    const links = speaker && Array.isArray(speaker.social) ? speaker.social : [];
    for (let i = 0; i < links.length; i += 1) {
      if (links[i].key === "website") {
        const brand = brandFromWebsite(links[i].url);
        if (brand) {
          return brand;
        }
      }
    }
    for (let i = 0; i < links.length; i += 1) {
      const link = links[i];
      if (link.key === "twitter") {
        const handle = handleFromUrl(link.url, /(^|\.)x\.com$|twitter\.com$/i);
        if (handle) {
          return handle.replace(/^@/, "").split(/[._-]/).map(titleCase).join(" ");
        }
      }
      if (link.key === "instagram") {
        const handle = handleFromUrl(link.url, /instagram\.com$/i);
        if (handle) {
          return handle.replace(/^@/, "").split(/[._-]/).map(titleCase).join(" ");
        }
      }
      if (link.key === "linkedin") {
        const parsed = parseUrl(link.url);
        const slug = parsed ? parsed.pathname.split("/").filter(Boolean).pop() : "";
        if (slug) {
          return slug.split(/[-_]+/).map(titleCase).join(" ");
        }
      }
    }
    return trim(speaker && speaker.name);
  }

  function deriveSpellingHints(speaker, brand) {
    const name = trim(speaker && speaker.name);
    const hints = [];
    if (name) {
      hints.push(name);
      const parts = name.split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        hints.push(`${parts[parts.length - 1]}, ${parts[0]}`);
        hints.push(parts[0]);
      }
    }
    if (brand && brand.toLowerCase() !== name.toLowerCase()) {
      hints.push(brand);
    }
    const links = speaker && Array.isArray(speaker.social) ? speaker.social : [];
    links.forEach((link) => {
      if (link.key === "twitter") {
        const handle = handleFromUrl(link.url, /(^|\.)x\.com$|twitter\.com$/i);
        if (handle) {
          hints.push(handle);
        }
      }
    });
    return uniqueList(hints).join(", ");
  }

  function createSpeakerReview(speaker, episodeName) {
    const entry = speaker || {};
    const brand = deriveBrand(entry);
    const topics = topicsFromEpisode(episodeName, entry.role);
    return {
      role: trim(entry.role),
      displayName: trim(entry.name),
      brand: brand,
      topics: topics.join(", "),
      spellingHints: deriveSpellingHints(entry, brand),
      socialCount: Array.isArray(entry.social) ? entry.social.length : 0,
      approved: false,
    };
  }

  function createReview(episodeSummary) {
    const episode = episodeSummary || {};
    const speakers = Array.isArray(episode.speakers) ? episode.speakers : [];
    return {
      episodeName: trim(episode.episodeName),
      approved: false,
      speakers: speakers.map((speaker) => createSpeakerReview(speaker, episode.episodeName)),
    };
  }

  function getSpeakerReview(review, role) {
    const speakers = review && Array.isArray(review.speakers) ? review.speakers : [];
    return speakers.find((item) => item.role === role) || null;
  }

  function updateSpeakerReview(review, index, patch) {
    const base = clone(review || createReview({}));
    const speakers = Array.isArray(base.speakers) ? base.speakers : [];
    if (index < 0 || index >= speakers.length) {
      return base;
    }
    const changes = patch || {};
    const next = Object.assign({}, speakers[index]);
    if (changes.displayName != null) {
      next.displayName = trim(changes.displayName);
    }
    if (changes.brand != null) {
      next.brand = trim(changes.brand);
    }
    if (changes.topics != null) {
      next.topics = trim(changes.topics);
    }
    if (changes.spellingHints != null) {
      next.spellingHints = trim(changes.spellingHints);
    }
    speakers[index] = next;
    base.speakers = speakers;
    base.approved = false;
    return base;
  }

  function approveReview(review) {
    const base = clone(review || createReview({}));
    base.approved = true;
    base.speakers = (base.speakers || []).map((speaker) => Object.assign({}, speaker, { approved: true }));
    return base;
  }

  function isReviewApproved(review) {
    return Boolean(review && review.approved);
  }

  function spellingPairs(review) {
    const pairs = [];
    (review && review.speakers ? review.speakers : []).forEach((speaker) => {
      const canonical = trim(speaker.displayName);
      if (!canonical) {
        return;
      }
      uniqueList((speaker.spellingHints || "").split(",")).forEach((hint) => {
        if (hint.toLowerCase() !== canonical.toLowerCase()) {
          pairs.push({ from: hint, to: canonical });
        }
      });
    });
    return pairs;
  }

  function applySpelling(text, review) {
    let next = trim(text);
    if (!next) {
      return next;
    }
    const canonicals = (review && review.speakers ? review.speakers : [])
      .map((speaker) => trim(speaker.displayName))
      .filter(Boolean);
    const pairs = spellingPairs(review).sort((a, b) => b.from.length - a.from.length);
    pairs.forEach((pair) => {
      const canonicalInText = canonicals.find((name) => next.toLowerCase().indexOf(name.toLowerCase()) >= 0);
      if (canonicalInText && canonicalInText.toLowerCase().indexOf(pair.from.toLowerCase()) >= 0) {
        return;
      }
      const pattern = new RegExp(`\\b${pair.from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
      next = next.replace(pattern, pair.to);
    });
    return next;
  }

  function primaryTopic(speakerReview) {
    const topics = trim(speakerReview && speakerReview.topics)
      .split(",")
      .map((item) => trim(item))
      .filter(Boolean);
    return topics[0] || "Highlight";
  }

  function enrichTextForType(typeId, text, speakerRole, review) {
    const speaker = getSpeakerReview(review, speakerRole);
    const base = applySpelling(trim(text), review);
    if (!speaker) {
      return base;
    }
    if (typeId === "caption") {
      const brand = trim(speaker.brand);
      const name = trim(speaker.displayName);
      if (brand && brand.toLowerCase() !== name.toLowerCase()) {
        return applySpelling(`${base} — ${name} · ${brand}`, review);
      }
      return applySpelling(`${base} — ${name}`, review);
    }
    if (typeId === "title") {
      const brand = trim(speaker.brand) || trim(speaker.displayName);
      return applySpelling(`${brand}: ${base}`, review);
    }
    if (typeId === "callout") {
      return applySpelling(`${primaryTopic(speaker)}: ${base}`, review);
    }
    return base;
  }

  function suggestDefaultText(typeId, speakerRole, review) {
    const speaker = getSpeakerReview(review, speakerRole);
    if (!speaker) {
      return "";
    }
    if (typeId === "caption") {
      return enrichTextForType("caption", "Welcome back", speakerRole, review);
    }
    if (typeId === "title") {
      return enrichTextForType("title", primaryTopic(speaker), speakerRole, review);
    }
    if (typeId === "callout") {
      return enrichTextForType("callout", "Key point to highlight", speakerRole, review);
    }
    return "";
  }

  function applyContextToMoment(moment, review) {
    const item = moment || {};
    if (CONTEXT_TYPES.indexOf(item.type) < 0 || !isReviewApproved(review)) {
      return item;
    }
    return Object.assign({}, item, {
      text: enrichTextForType(item.type, item.text, item.speakerRole, review),
      speakerName: getSpeakerReview(review, item.speakerRole)
        ? getSpeakerReview(review, item.speakerRole).displayName
        : item.speakerName,
    });
  }

  function applyContextToBoard(board, review) {
    const base = board && typeof board === "object" ? clone(board) : { moments: [] };
    if (!isReviewApproved(review)) {
      return base;
    }
    base.moments = (Array.isArray(base.moments) ? base.moments : []).map((moment) => applyContextToMoment(moment, review));
    return base;
  }

  function summarizeReview(review) {
    const speakers = review && Array.isArray(review.speakers) ? review.speakers : [];
    const speakerLines = speakers.map((speaker) => {
      const brand = trim(speaker.brand);
      const name = trim(speaker.displayName) || speaker.role;
      return brand && brand.toLowerCase() !== name.toLowerCase() ? `${name} · ${brand}` : name;
    });
    const reviewLine = speakers.length
      ? `Social context: ${speakerLines.join("; ")}${isReviewApproved(review) ? " (approved)" : ""}`
      : "";
    return {
      speakerCount: speakers.length,
      approved: isReviewApproved(review),
      speakerLines,
      reviewLine,
    };
  }

  function serializeReview(review) {
    return JSON.stringify(review || createReview({}));
  }

  function deserializeReview(json, episodeSummary) {
    if (!json) {
      return createReview(episodeSummary || {});
    }
    try {
      const parsed = JSON.parse(json);
      if (!parsed || !Array.isArray(parsed.speakers)) {
        return createReview(episodeSummary || {});
      }
      return parsed;
    } catch (err) {
      return createReview(episodeSummary || {});
    }
  }

  const api = {
    CONTEXT_TYPES,
    createReview,
    getSpeakerReview,
    updateSpeakerReview,
    approveReview,
    isReviewApproved,
    applySpelling,
    enrichTextForType,
    suggestDefaultText,
    applyContextToMoment,
    applyContextToBoard,
    summarizeReview,
    serializeReview,
    deserializeReview,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
    return;
  }

  global.PdcSocialContext = api;
}(typeof window !== "undefined" ? window : globalThis));
