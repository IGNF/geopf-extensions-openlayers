/**
 * DOM minimal pour les tests du contrôle CatalogExtentFilter (sans dépendance externe) :
 * éléments, classes, attributs, sélecteurs simples (tag, #id, .classe, [attr], [attr="v"],
 * descendant) et MutationObserver (childList, attributes avec oldValue, takeRecords).
 */

const observers = new Set();

function notify (record) {
    for (const observer of observers) {
        observer._consider(record);
    }
}

class FakeText {

    constructor (data) {
        this.nodeType = 3;
        this.data = String(data);
        this.parentNode = null;
    }

    get textContent () { return this.data; }

    cloneNode () { return new FakeText(this.data); }

}

class FakeClassList {

    constructor (element) { this.element = element; }

    _get () { return (this.element.getAttribute("class") || "").split(/\s+/).filter(Boolean); }

    _set (classes) { this.element.setAttribute("class", classes.join(" ")); }

    contains (name) { return this._get().includes(name); }

    add (...names) {
        const classes = this._get();
        const missing = names.filter((name) => !classes.includes(name));
        if (missing.length) {
            this._set(classes.concat(missing));
        }
    }

    remove (...names) {
        const classes = this._get();
        if (names.some((name) => classes.includes(name))) {
            this._set(classes.filter((name) => !names.includes(name)));
        }
    }

    toggle (name, force) {
        const present = force === undefined ? !this.contains(name) : force;
        if (present) {
            this.add(name);
        } else {
            this.remove(name);
        }
        return present;
    }

}

function parseCompound (text) {
    const compound = { tag : null, ids : [], classes : [], attrs : [] };
    const re = /([a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g;
    let match;
    while ((match = re.exec(text))) {
        if (match[1]) {
            compound.tag = match[1].toUpperCase();
        } else if (match[2]) {
            compound.ids.push(match[2]);
        } else if (match[3]) {
            compound.classes.push(match[3]);
        } else {
            compound.attrs.push([match[4], match[5]]);
        }
    }
    return compound;
}

function matchesCompound (element, compound) {
    if (element.nodeType !== 1) {
        return false;
    }
    if (compound.tag && element.tagName !== compound.tag) {
        return false;
    }
    if (compound.ids.some((id) => element.id !== id)) {
        return false;
    }
    if (compound.classes.some((name) => !element.classList.contains(name))) {
        return false;
    }
    return compound.attrs.every(([name, value]) => {
        return element.hasAttribute(name) && (value === undefined || element.getAttribute(name) === value);
    });
}

function matchesSelector (element, selector) {
    return selector.split(",").some((group) => {
        const parts = group.trim().split(/\s+/).map(parseCompound);
        if (!matchesCompound(element, parts[parts.length - 1])) {
            return false;
        }
        let index = parts.length - 2;
        let ancestor = element.parentNode;
        while (index >= 0 && ancestor) {
            if (matchesCompound(ancestor, parts[index])) {
                index--;
            }
            ancestor = ancestor.parentNode;
        }
        return index < 0;
    });
}

class FakeElement {

    constructor (tagName) {
        this.nodeType = 1;
        this.tagName = String(tagName).toUpperCase();
        this.attributes = new Map();
        this.childNodes = [];
        this.parentNode = null;
        this.classList = new FakeClassList(this);
        this.style = {};
        this.listeners = new Map();
        this.dataset = new Proxy({}, {
            get : (target, prop) => this.getAttribute("data-" + String(prop).replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())) ?? undefined
        });
    }

    get id () { return this.getAttribute("id") || ""; }

    set id (value) { this.setAttribute("id", value); }

    get className () { return this.getAttribute("class") || ""; }

    set className (value) { this.setAttribute("class", value); }

    get children () { return this.childNodes.filter((node) => node.nodeType === 1); }

    get textContent () { return this.childNodes.map((node) => node.textContent).join(""); }

    set textContent (value) {
        const removed = this.childNodes.slice();
        removed.forEach((node) => { node.parentNode = null; });
        this.childNodes = [];
        const added = [];
        if (value !== "" && value !== null && value !== undefined) {
            const text = new FakeText(value);
            text.parentNode = this;
            this.childNodes.push(text);
            added.push(text);
        }
        notify({ type : "childList", target : this, addedNodes : added, removedNodes : removed });
    }

    getAttribute (name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }

    hasAttribute (name) { return this.attributes.has(name); }

    setAttribute (name, value) {
        const oldValue = this.getAttribute(name);
        this.attributes.set(name, String(value));
        notify({ type : "attributes", target : this, attributeName : name, oldValue });
    }

    removeAttribute (name) {
        if (!this.attributes.has(name)) {
            return;
        }
        const oldValue = this.getAttribute(name);
        this.attributes.delete(name);
        notify({ type : "attributes", target : this, attributeName : name, oldValue });
    }

    _detachChild (node) {
        const index = this.childNodes.indexOf(node);
        if (index !== -1) {
            this.childNodes.splice(index, 1);
            node.parentNode = null;
            notify({ type : "childList", target : this, addedNodes : [], removedNodes : [node] });
        }
    }

    insertBefore (node, reference) {
        if (node.parentNode) {
            node.parentNode._detachChild(node);
        }
        const index = reference ? this.childNodes.indexOf(reference) : -1;
        if (index === -1) {
            this.childNodes.push(node);
        } else {
            this.childNodes.splice(index, 0, node);
        }
        node.parentNode = this;
        notify({ type : "childList", target : this, addedNodes : [node], removedNodes : [] });
        return node;
    }

    appendChild (node) { return this.insertBefore(node, null); }

    removeChild (node) { this._detachChild(node); return node; }

    remove () {
        if (this.parentNode) {
            this.parentNode._detachChild(this);
        }
    }

    contains (node) {
        for (let current = node; current; current = current.parentNode) {
            if (current === this) {
                return true;
            }
        }
        return false;
    }

    matches (selector) { return matchesSelector(this, selector); }

    closest (selector) {
        for (let current = this; current && current.nodeType === 1; current = current.parentNode) {
            if (current.matches(selector)) {
                return current;
            }
        }
        return null;
    }

    _descendants (result = []) {
        for (const child of this.children) {
            result.push(child);
            child._descendants(result);
        }
        return result;
    }

    querySelectorAll (selector) { return this._descendants().filter((element) => element.matches(selector)); }

    querySelector (selector) { return this.querySelectorAll(selector)[0] || null; }

    cloneNode (deep) {
        const clone = new FakeElement(this.tagName);
        for (const [name, value] of this.attributes) {
            clone.attributes.set(name, value);
        }
        if (deep) {
            for (const child of this.childNodes) {
                const copy = child.cloneNode(true);
                copy.parentNode = clone;
                clone.childNodes.push(copy);
            }
        }
        return clone;
    }

    addEventListener (type, fn) {
        if (!this.listeners.has(type)) {
            this.listeners.set(type, new Set());
        }
        this.listeners.get(type).add(fn);
    }

    removeEventListener (type, fn) {
        if (this.listeners.has(type)) {
            this.listeners.get(type).delete(fn);
        }
    }

    dispatchEvent (event) {
        event.target = this;
        for (const fn of this.listeners.get(event.type) || []) {
            fn(event);
        }
    }

}

class FakeMutationObserver {

    constructor (callback) {
        this.callback = callback;
        this.queue = [];
        this.scheduled = false;
        this.root = null;
        this.options = null;
    }

    observe (root, options) {
        this.root = root;
        this.options = options;
        observers.add(this);
    }

    disconnect () {
        observers.delete(this);
        this.queue = [];
    }

    takeRecords () {
        const records = this.queue;
        this.queue = [];
        return records;
    }

    _consider (record) {
        if (!this.root.contains(record.target)) {
            return;
        }
        if (record.type === "attributes") {
            if (!this.options.attributes || (this.options.attributeFilter && !this.options.attributeFilter.includes(record.attributeName))) {
                return;
            }
        } else if (!this.options.childList) {
            return;
        }
        this.queue.push(record);
        if (!this.scheduled) {
            this.scheduled = true;
            queueMicrotask(() => {
                this.scheduled = false;
                const records = this.takeRecords();
                if (records.length && observers.has(this)) {
                    this.callback(records, this);
                }
            });
        }
    }

}

export function installFakeDom () {
    globalThis.window = globalThis.window || {};
    globalThis.document = {
        createElement : (tagName) => new FakeElement(tagName),
        createTextNode : (data) => new FakeText(data)
    };
    globalThis.MutationObserver = FakeMutationObserver;
}

export { FakeElement };
