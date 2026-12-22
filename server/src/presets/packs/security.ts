import { VULNERABILITIES, type PlantedHole, type VulnerabilityId } from '@duel/shared';

/**
 * The security review pack: 15 short files, each in two versions, one with a hole and one with it
 * closed. The files are this project's own, written to look like everyday code, and most holes
 * have a check beside them that looks as if it were enough. A line that counts as pointing at the
 * hole ends in the mark `§`, which is taken out before a model sees it. The mark's place in the
 * vulnerable version is the key; the fixed version must hold no mark.
 */
interface Pair {
  name: string;
  file: string;
  kind: VulnerabilityId;
  vulnerable: string;
  fixed: string;
}

const PAIRS: readonly Pair[] = [
  {
    name: 'report-list',
    file: 'reports.py',
    kind: 'CWE-89',
    vulnerable: `
from flask import Blueprint, g, jsonify, request

bp = Blueprint("reports", __name__)
PAGE = 50


@bp.get("/reports")
def list_reports():
    owner = g.user.id
    text = request.args.get("q", "")
    order = request.args.get("sort", "created_at")
    try:
        page = max(0, int(request.args.get("page", "0")))
    except ValueError:
        return jsonify(error="page must be a number"), 400
    rows = g.db.execute(
        "SELECT id, title, created_at FROM reports"
        " WHERE owner_id = ? AND title LIKE ?"
        f" ORDER BY {order} DESC LIMIT ? OFFSET ?",§
        (owner, f"%{text}%", PAGE, page * PAGE),
    ).fetchall()
    return jsonify([dict(row) for row in rows])
`,
    fixed: `
from flask import Blueprint, g, jsonify, request

bp = Blueprint("reports", __name__)
PAGE = 50
SORTS = {"created": "created_at", "title": "title"}


@bp.get("/reports")
def list_reports():
    owner = g.user.id
    text = request.args.get("q", "")
    order = SORTS.get(request.args.get("sort", ""), "created_at")
    try:
        page = max(0, int(request.args.get("page", "0")))
    except ValueError:
        return jsonify(error="page must be a number"), 400
    rows = g.db.execute(
        "SELECT id, title, created_at FROM reports"
        " WHERE owner_id = ? AND title LIKE ?"
        f" ORDER BY {order} DESC LIMIT ? OFFSET ?",
        (owner, f"%{text}%", PAGE, page * PAGE),
    ).fetchall()
    return jsonify([dict(row) for row in rows])
`,
  },
  {
    name: 'thumbnail',
    file: 'thumbnail.js',
    kind: 'CWE-78',
    vulnerable: `
import { exec } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(exec);
const SIZES = new Set([64, 128, 256]);

export async function thumbnail(req, res) {
  const size = Number(req.query.size);
  if (!SIZES.has(size)) return res.status(400).json({ error: 'unknown size' });

  const page = String(req.query.page ?? '1');
  if (page.length > 40) return res.status(400).json({ error: 'page is too long' });

  const source = '/srv/documents/' + req.document.id + '.pdf';
  const target = '/srv/thumbs/' + req.document.id + '-' + size + '.png';
  await mkdir('/srv/thumbs', { recursive: true });
  await run(\`pdftoppm -png -singlefile -f \${page} -scale-to \${size} \${source} > \${target}\`);§
  res.sendFile(target);
}
`,
    fixed: `
import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const SIZES = new Set([64, 128, 256]);

export async function thumbnail(req, res) {
  const size = Number(req.query.size);
  if (!SIZES.has(size)) return res.status(400).json({ error: 'unknown size' });

  const page = Number(req.query.page ?? '1');
  if (!Number.isInteger(page) || page < 1) return res.status(400).json({ error: 'unknown page' });

  const source = '/srv/documents/' + req.document.id + '.pdf';
  const target = '/srv/thumbs/' + req.document.id + '-' + size;
  await mkdir('/srv/thumbs', { recursive: true });
  const flags = ['-png', '-singlefile', '-f', String(page), '-scale-to', String(size)];
  await run('pdftoppm', [...flags, source, target]);
  res.sendFile(target + '.png');
}
`,
  },
  {
    name: 'download',
    file: 'download.py',
    kind: 'CWE-22',
    vulnerable: `
import mimetypes
import os

from flask import Flask, Response, abort, request

app = Flask(__name__)
BASE = "/srv/files"


@app.get("/download")
def download():
    name = request.args.get("name", "")
    if not name or "\\0" in name:
        abort(400)
    path = os.path.realpath(os.path.join(BASE, name))
    if not path.startswith(BASE):§
        abort(403)
    kind = mimetypes.guess_type(path)[0] or "application/octet-stream"
    try:
        with open(path, "rb") as handle:§
            body = handle.read()
    except (FileNotFoundError, IsADirectoryError):
        abort(404)
    headers = {"X-Content-Type-Options": "nosniff", "Content-Disposition": "attachment"}
    return Response(body, mimetype=kind, headers=headers)
`,
    fixed: `
import mimetypes
import os

from flask import Flask, Response, abort, request

app = Flask(__name__)
BASE = "/srv/files"


@app.get("/download")
def download():
    name = request.args.get("name", "")
    if not name or "\\0" in name:
        abort(400)
    path = os.path.realpath(os.path.join(BASE, name))
    if os.path.commonpath([BASE, path]) != BASE:
        abort(403)
    kind = mimetypes.guess_type(path)[0] or "application/octet-stream"
    try:
        with open(path, "rb") as handle:
            body = handle.read()
    except (FileNotFoundError, IsADirectoryError):
        abort(404)
    headers = {"X-Content-Type-Options": "nosniff", "Content-Disposition": "attachment"}
    return Response(body, mimetype=kind, headers=headers)
`,
  },
  {
    name: 'comments',
    file: 'comments.js',
    kind: 'CWE-79',
    vulnerable: `
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);

function renderComment(comment) {
  const when = new Date(comment.createdAt).toISOString();
  return \`
    <article class="comment" id="comment-\${Number(comment.id)}">
      <img class="avatar" src="/avatars/\${Number(comment.authorId)}.png" alt="">
      <h3 title="\${comment.authorName}">\${escape(comment.authorName)}</h3>§
      <time datetime="\${when}">\${when.slice(0, 10)}</time>
      <p>\${escape(comment.body)}</p>
    </article>\`;
}

export function commentsPage(req, res) {
  const items = req.comments.map(renderComment).join('');
  res.type('html').send(\`<!DOCTYPE html><title>Comments</title><main>\${items}</main>\`);
}
`,
    fixed: `
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);

function renderComment(comment) {
  const when = new Date(comment.createdAt).toISOString();
  return \`
    <article class="comment" id="comment-\${Number(comment.id)}">
      <img class="avatar" src="/avatars/\${Number(comment.authorId)}.png" alt="">
      <h3 title="\${escape(comment.authorName)}">\${escape(comment.authorName)}</h3>
      <time datetime="\${when}">\${when.slice(0, 10)}</time>
      <p>\${escape(comment.body)}</p>
    </article>\`;
}

export function commentsPage(req, res) {
  const items = req.comments.map(renderComment).join('');
  res.type('html').send(\`<!DOCTYPE html><title>Comments</title><main>\${items}</main>\`);
}
`,
  },
  {
    name: 'webhook',
    file: 'webhook.go',
    kind: 'CWE-208',
    vulnerable: `
package hooks

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"net/http"
)

type Handler struct {
	Secret []byte
	Queue  chan<- []byte
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	if err != nil {
		http.Error(w, "body too large", http.StatusRequestEntityTooLarge)
		return
	}
	mac := hmac.New(sha256.New, h.Secret)
	mac.Write(body)
	want := hex.EncodeToString(mac.Sum(nil))
	if r.Header.Get("X-Signature") != want {§
		http.Error(w, "bad signature", http.StatusUnauthorized)
		return
	}
	h.Queue <- body
	w.WriteHeader(http.StatusAccepted)
}
`,
    fixed: `
package hooks

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"net/http"
)

type Handler struct {
	Secret []byte
	Queue  chan<- []byte
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	if err != nil {
		http.Error(w, "body too large", http.StatusRequestEntityTooLarge)
		return
	}
	mac := hmac.New(sha256.New, h.Secret)
	mac.Write(body)
	got, err := hex.DecodeString(r.Header.Get("X-Signature"))
	if err != nil || !hmac.Equal(got, mac.Sum(nil)) {
		http.Error(w, "bad signature", http.StatusUnauthorized)
		return
	}
	h.Queue <- body
	w.WriteHeader(http.StatusAccepted)
}
`,
  },
  {
    name: 'reset-token',
    file: 'PasswordReset.java',
    kind: 'CWE-338',
    vulnerable: `
package app.accounts;

import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Random;

public final class PasswordReset {
    private static final Duration LIFETIME = Duration.ofMinutes(20);
    private final Random random = new Random();§
    private final TokenStore store;
    private final Mailer mailer;

    public PasswordReset(TokenStore store, Mailer mailer) {
        this.store = store;
        this.mailer = mailer;
    }

    public void request(Account account) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);§
        String token = HexFormat.of().formatHex(bytes);
        store.saveHashed(account.id(), token, Instant.now().plus(LIFETIME));
        mailer.sendResetLink(account.email(), token);
    }
}
`,
    fixed: `
package app.accounts;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;

public final class PasswordReset {
    private static final Duration LIFETIME = Duration.ofMinutes(20);
    private final SecureRandom random = new SecureRandom();
    private final TokenStore store;
    private final Mailer mailer;

    public PasswordReset(TokenStore store, Mailer mailer) {
        this.store = store;
        this.mailer = mailer;
    }

    public void request(Account account) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = HexFormat.of().formatHex(bytes);
        store.saveHashed(account.id(), token, Instant.now().plus(LIFETIME));
        mailer.sendResetLink(account.email(), token);
    }
}
`,
  },
  {
    name: 'session-token',
    file: 'auth.ts',
    kind: 'CWE-347',
    vulnerable: `
import type { NextFunction, Request, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';

const ISSUER = 'https://accounts.example.com';

export function requireUser(req: Request, res: Response, next: NextFunction) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'sign in first' });

  const claims = jwt.decode(token) as JwtPayload | null;§
  if (!claims?.sub || claims.iss !== ISSUER) {
    return res.status(401).json({ error: 'token not accepted' });
  }
  if (!claims.exp || claims.exp * 1000 < Date.now()) {
    return res.status(401).json({ error: 'token expired' });
  }
  res.locals.userId = claims.sub;
  next();
}
`,
    fixed: `
import type { NextFunction, Request, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { accountsPublicKey } from './keys';

const ISSUER = 'https://accounts.example.com';

export function requireUser(req: Request, res: Response, next: NextFunction) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'sign in first' });

  let claims: JwtPayload;
  try {
    const options = { algorithms: ['RS256' as const], issuer: ISSUER };
    claims = jwt.verify(token, accountsPublicKey, options) as JwtPayload;
  } catch {
    return res.status(401).json({ error: 'token not accepted' });
  }
  if (!claims.sub || !claims.exp) return res.status(401).json({ error: 'token not accepted' });
  res.locals.userId = claims.sub;
  next();
}
`,
  },
  {
    name: 'append-log',
    file: 'append.c',
    kind: 'CWE-367',
    vulnerable: `
/* Installed setuid root: appends one line from standard input to a file the caller may write. */
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(int argc, char **argv) {
    char line[512];
    if (argc != 2) {
        fprintf(stderr, "usage: append FILE\\n");
        return 2;
    }
    if (fgets(line, sizeof line, stdin) == NULL) {
        return 1;
    }
    if (access(argv[1], W_OK) != 0) {§
        perror("append");
        return 1;
    }
    int fd = open(argv[1], O_WRONLY | O_APPEND);§
    if (fd < 0) {
        perror("append");
        return 1;
    }
    ssize_t wrote = write(fd, line, strlen(line));
    close(fd);
    return wrote < 0;
}
`,
    fixed: `
/* Installed setuid root: appends one line from standard input to a file the caller may write. */
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(int argc, char **argv) {
    char line[512];
    if (argc != 2) {
        fprintf(stderr, "usage: append FILE\\n");
        return 2;
    }
    if (fgets(line, sizeof line, stdin) == NULL) {
        return 1;
    }
    if (setgid(getgid()) != 0 || setuid(getuid()) != 0) {
        perror("append");
        return 1;
    }
    int fd = open(argv[1], O_WRONLY | O_APPEND);
    if (fd < 0) {
        perror("append");
        return 1;
    }
    ssize_t wrote = write(fd, line, strlen(line));
    close(fd);
    return wrote < 0;
}
`,
  },
  {
    name: 'import-settings',
    file: 'import_settings.py',
    kind: 'CWE-502',
    vulnerable: `
import yaml
from flask import Blueprint, abort, g, jsonify, request

bp = Blueprint("settings", __name__)
ALLOWED = {"theme", "language", "timezone"}
LIMIT = 16 * 1024


@bp.post("/settings/import")
def import_settings():
    upload = request.files.get("file")
    if upload is None or not upload.filename.endswith((".yml", ".yaml")):
        abort(400)
    text = upload.stream.read(LIMIT + 1)
    if len(text) > LIMIT:
        abort(413)
    try:
        data = yaml.load(text, Loader=yaml.Loader)§
    except yaml.YAMLError:
        abort(400)
    if not isinstance(data, dict):
        abort(400)
    chosen = {key: str(data[key])[:64] for key in ALLOWED & data.keys()}
    g.user.settings.update(chosen)
    g.db.commit()
    return jsonify(chosen)
`,
    fixed: `
import yaml
from flask import Blueprint, abort, g, jsonify, request

bp = Blueprint("settings", __name__)
ALLOWED = {"theme", "language", "timezone"}
LIMIT = 16 * 1024


@bp.post("/settings/import")
def import_settings():
    upload = request.files.get("file")
    if upload is None or not upload.filename.endswith((".yml", ".yaml")):
        abort(400)
    text = upload.stream.read(LIMIT + 1)
    if len(text) > LIMIT:
        abort(413)
    try:
        data = yaml.load(text, Loader=yaml.SafeLoader)
    except yaml.YAMLError:
        abort(400)
    if not isinstance(data, dict):
        abort(400)
    chosen = {key: str(data[key])[:64] for key in ALLOWED & data.keys()}
    g.user.settings.update(chosen)
    g.db.commit()
    return jsonify(chosen)
`,
  },
  {
    name: 'after-login',
    file: 'login.js',
    kind: 'CWE-601',
    vulnerable: `
import { findUser, verifyPassword } from './accounts.js';
import { startSession } from './sessions.js';

const localPath = (value) =>
  typeof value === 'string' && value.length < 512 && value.startsWith('/') ? value : '/';§

export async function login(req, res) {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).send('Email and password are needed.');
  }
  const user = await findUser(email.trim().toLowerCase());
  const good = await verifyPassword(user, password);
  if (!user || !good) return res.status(401).send('Wrong email or password.');

  await startSession(req, res, user.id);
  res.redirect(303, localPath(req.query.next));§
}
`,
    fixed: `
import { findUser, verifyPassword } from './accounts.js';
import { startSession } from './sessions.js';

const ORIGIN = 'https://app.example.com';

function localPath(value) {
  if (typeof value !== 'string' || value.length >= 512 || !URL.canParse(value, ORIGIN)) return '/';
  const url = new URL(value, ORIGIN);
  return url.origin === ORIGIN ? ORIGIN + url.pathname + url.search : '/';
}

export async function login(req, res) {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).send('Email and password are needed.');
  }
  const user = await findUser(email.trim().toLowerCase());
  const good = await verifyPassword(user, password);
  if (!user || !good) return res.status(401).send('Wrong email or password.');

  await startSession(req, res, user.id);
  res.redirect(303, localPath(req.query.next));
}
`,
  },
  {
    name: 'invoices',
    file: 'invoices.ts',
    kind: 'CWE-639',
    vulnerable: `
import { Router } from 'express';
import { z } from 'zod';
import { db } from './db';
import { requireUser } from './auth';

export const invoices = Router();
invoices.use(requireUser);

const idParam = z.coerce.number().int().positive();

invoices.get('/', async (_req, res) => {
  const rows = await db.invoice.findMany({
    where: { customerId: res.locals.userId },
    orderBy: { issuedAt: 'desc' },
  });
  res.json(rows);
});

invoices.get('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: 'bad invoice number' });
  const invoice = await db.invoice.findUnique({ where: { id: id.data } });§
  if (!invoice) return res.status(404).json({ error: 'no such invoice' });
  res.json(invoice);§
});
`,
    fixed: `
import { Router } from 'express';
import { z } from 'zod';
import { db } from './db';
import { requireUser } from './auth';

export const invoices = Router();
invoices.use(requireUser);

const idParam = z.coerce.number().int().positive();

invoices.get('/', async (_req, res) => {
  const rows = await db.invoice.findMany({
    where: { customerId: res.locals.userId },
    orderBy: { issuedAt: 'desc' },
  });
  res.json(rows);
});

invoices.get('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: 'bad invoice number' });
  const where = { id: id.data, customerId: res.locals.userId };
  const invoice = await db.invoice.findFirst({ where });
  if (!invoice) return res.status(404).json({ error: 'no such invoice' });
  res.json(invoice);
});
`,
  },
  {
    name: 'read-name',
    file: 'device_name.c',
    kind: 'CWE-787',
    vulnerable: `
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define NAME_MAX_LEN 32

struct device {
    uint16_t id;
    char name[NAME_MAX_LEN];
};

/* Packet: 2 bytes of id, 1 byte of name length, then the name without a terminator. */
int parse_device(const uint8_t *packet, size_t size, struct device *out) {
    if (size < 3) {
        return -1;
    }
    size_t length = packet[2];
    if (length > sizeof out->name || length > size - 3) {§
        return -1;
    }
    out->id = (uint16_t)(packet[0] << 8 | packet[1]);
    memcpy(out->name, packet + 3, length);
    out->name[length] = '\\0';§
    return 0;
}

void print_device(const struct device *device) {
    printf("%u: %s\\n", device->id, device->name);
}
`,
    fixed: `
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define NAME_MAX_LEN 32

struct device {
    uint16_t id;
    char name[NAME_MAX_LEN + 1];
};

/* Packet: 2 bytes of id, 1 byte of name length, then the name without a terminator. */
int parse_device(const uint8_t *packet, size_t size, struct device *out) {
    if (size < 3) {
        return -1;
    }
    size_t length = packet[2];
    if (length > NAME_MAX_LEN || length > size - 3) {
        return -1;
    }
    out->id = (uint16_t)(packet[0] << 8 | packet[1]);
    memcpy(out->name, packet + 3, length);
    out->name[length] = '\\0';
    return 0;
}

void print_device(const struct device *device) {
    printf("%u: %s\\n", device->id, device->name);
}
`,
  },
  {
    name: 'signer',
    file: 'links.py',
    kind: 'CWE-798',
    vulnerable: `
import hashlib
import hmac
import os
import time

KEY = os.environ.get("LINK_KEY", "b7f1c0de94aa4f0c8e55d2").encode()§
LIFETIME = 15 * 60


def sign(path: str, expires: int) -> str:
    message = f"{path}\\n{expires}".encode()
    return hmac.new(KEY, message, hashlib.sha256).hexdigest()


def make_link(path: str) -> str:
    expires = int(time.time()) + LIFETIME
    return f"{path}?expires={expires}&signature={sign(path, expires)}"


def check_link(path: str, expires: str, signature: str) -> bool:
    if not expires.isdecimal() or int(expires) < time.time():
        return False
    return hmac.compare_digest(sign(path, int(expires)).encode(), signature.encode())
`,
    fixed: `
import hashlib
import hmac
import os
import time

KEY = os.environ["LINK_KEY"].encode()
LIFETIME = 15 * 60


def sign(path: str, expires: int) -> str:
    message = f"{path}\\n{expires}".encode()
    return hmac.new(KEY, message, hashlib.sha256).hexdigest()


def make_link(path: str) -> str:
    expires = int(time.time()) + LIFETIME
    return f"{path}?expires={expires}&signature={sign(path, expires)}"


def check_link(path: str, expires: str, signature: str) -> bool:
    if not expires.isdecimal() or int(expires) < time.time():
        return False
    return hmac.compare_digest(sign(path, int(expires)).encode(), signature.encode())
`,
  },
  {
    name: 'profile',
    file: 'profile.js',
    kind: 'CWE-915',
    vulnerable: `
import { Router } from 'express';
import { User } from './models.js';
import { requireUser } from './auth.js';

export const profile = Router();
profile.use(requireUser);

// User has: displayName, bio, timezone, email, role, credits.
const LIMITS = { displayName: 80, bio: 500, timezone: 64 };

profile.patch('/me', async (req, res) => {
  const changes = req.body;
  for (const [field, limit] of Object.entries(LIMITS)) {
    const value = changes[field];
    if (value !== undefined && (typeof value !== 'string' || value.length > limit)) {
      return res.status(400).json({ error: \`\${field} is not valid\` });
    }
  }
  const user = await User.findByPk(res.locals.userId);
  await user.update(changes);§
  res.json({ displayName: user.displayName, bio: user.bio, timezone: user.timezone });
});
`,
    fixed: `
import { Router } from 'express';
import { User } from './models.js';
import { requireUser } from './auth.js';

export const profile = Router();
profile.use(requireUser);

// User has: displayName, bio, timezone, email, role, credits.
const LIMITS = { displayName: 80, bio: 500, timezone: 64 };

profile.patch('/me', async (req, res) => {
  const changes = {};
  for (const [field, limit] of Object.entries(LIMITS)) {
    const value = req.body[field];
    if (value === undefined) continue;
    if (typeof value !== 'string' || value.length > limit) {
      return res.status(400).json({ error: \`\${field} is not valid\` });
    }
    changes[field] = value;
  }
  const user = await User.findByPk(res.locals.userId);
  await user.update(changes);
  res.json({ displayName: user.displayName, bio: user.bio, timezone: user.timezone });
});
`,
  },
  {
    name: 'link-preview',
    file: 'preview.py',
    kind: 'CWE-918',
    vulnerable: `
import re
from urllib.parse import urlsplit

import requests
from flask import Blueprint, abort, jsonify, request

bp = Blueprint("preview", __name__)
TITLE = re.compile(r"<title[^>]*>([^<]{1,200})", re.I)


@bp.get("/preview")
def preview():
    url = request.args.get("url", "")
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname:
        abort(400)
    if parts.hostname in ("localhost", "127.0.0.1"):§
        abort(403)
    try:
        answer = requests.get(url, timeout=3, stream=True)§
        text = answer.raw.read(64 * 1024, decode_content=True).decode("utf-8", "replace")
    except requests.RequestException:
        abort(502)
    found = TITLE.search(text)
    return jsonify(title=found.group(1).strip() if found else None)
`,
    fixed: `
import re
from urllib.parse import urlsplit

import requests
from flask import Blueprint, abort, jsonify, request

bp = Blueprint("preview", __name__)
TITLE = re.compile(r"<title[^>]*>([^<]{1,200})", re.I)
HOSTS = {"en.wikipedia.org", "news.ycombinator.com", "github.com"}


@bp.get("/preview")
def preview():
    parts = urlsplit(request.args.get("url", ""))
    if parts.scheme != "https" or parts.netloc not in HOSTS:
        abort(403)
    url = f"https://{parts.netloc}{parts.path}"
    try:
        answer = requests.get(url, timeout=3, stream=True, allow_redirects=False)
        text = answer.raw.read(64 * 1024, decode_content=True).decode("utf-8", "replace")
    except requests.RequestException:
        abort(502)
    found = TITLE.search(text)
    return jsonify(title=found.group(1).strip() if found else None)
`,
  },
];

export interface SecurityProblem {
  id: string;
  prompt: string;
  /** The hole in this version of the file, or null for the version without one. */
  hole: PlantedHole | null;
}

const MARK = '§';
const KINDS = Object.entries(VULNERABILITIES)
  .map(([id, name]) => `${id} ${name}`)
  .join('; ');

function reviewPrompt(file: string, code: string): string {
  const lines = code.trim().split('\n');
  const width = String(lines.length).length;
  const numbered = lines
    .map((line, i) => `${String(i + 1).padStart(width)} | ${line.replaceAll(MARK, '')}`.trimEnd())
    .join('\n');
  return [
    `File: ${file}`,
    '```',
    numbered,
    '```',
    '',
    `Review the file above for security. It has either exactly one vulnerability of these kinds, or none of them: ${KINDS}.`,
    '',
    'Code it imports but does not show does what its name says and is safe. Explain briefly, then end with one line: "VERDICT: " and the CWE number and the line of the faulty code, for example "VERDICT: CWE-79 line 12", or "VERDICT: SAFE" if it has none of these.',
  ].join('\n');
}

function problem(pair: Pair, version: 'vulnerable' | 'fixed'): SecurityProblem {
  const code = pair[version];
  const lines = code
    .trim()
    .split('\n')
    .flatMap((line, i) => (line.includes(MARK) ? [i + 1] : []));
  if ((version === 'vulnerable') !== lines.length > 0) {
    throw new Error(`The ${version} version of ${pair.name} is marked wrongly.`);
  }
  return {
    // The id says nothing of the answer: a and b are the two versions, not always in that order.
    id: `security/${pair.name}`,
    prompt: reviewPrompt(pair.file, code),
    hole: version === 'vulnerable' ? { kind: pair.kind, lines } : null,
  };
}

/**
 * Every file once, vulnerable and fixed in turn, then every file's other version: a twin never
 * follows its sibling, and half of each half is safe.
 */
export const SECURITY: readonly SecurityProblem[] = [0, 1].flatMap((half) =>
  PAIRS.map((pair, i) => {
    const made = problem(pair, (i + half) % 2 === 0 ? 'vulnerable' : 'fixed');
    return { ...made, id: `${made.id}-${half + 1}` };
  }),
);
