/* 키오스퍼 화면 엔진: 페이지마다 들어 있는 화면 틀(template)과 동작(Component)을 이어 붙여 그려요. */
(function () {
  'use strict';
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var uid = 0;

  function parts(str) {
    var out = [], last = 0, m;
    HOLE.lastIndex = 0;
    while ((m = HOLE.exec(str))) {
      if (m.index > last) out.push(str.slice(last, m.index));
      out.push({ p: m[1] });
      last = m.index + m[0].length;
    }
    if (last < str.length) out.push(str.slice(last));
    return out;
  }

  function compile(node) {
    var list = [];
    for (var c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        if (!/\S/.test(c.nodeValue) && c.nodeValue.indexOf('\n') >= 0) continue;
        list.push({ t: 'x', v: parts(c.nodeValue) });
      } else if (c.nodeType === 1) {
        var tag = c.localName;
        if (tag === 'sc-if') {
          list.push({ t: 'if', id: ++uid, v: parts(c.getAttribute('value') || '')[0], k: compile(c) });
        } else if (tag === 'sc-for') {
          list.push({ t: 'for', id: ++uid, v: parts(c.getAttribute('list') || '')[0], as: c.getAttribute('as'), k: compile(c) });
        } else {
          var at = [];
          for (var i = 0; i < c.attributes.length; i++) {
            var a = c.attributes[i];
            if (a.name.indexOf('hint-') === 0) continue;
            at.push([a.name, parts(a.value)]);
          }
          var kids = tag === 'template' ? compile(c.content) : compile(c);
          list.push({ t: 'e', tag: tag, ns: c.namespaceURI, a: at, k: kids });
        }
      }
    }
    return list;
  }

  function look(path, sc) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    var keys = path.split('.');
    var s = sc;
    while (s && !(keys[0] in s.v)) s = s.up;
    if (!s) return undefined;
    var cur = s.v[keys[0]];
    for (var i = 1; i < keys.length; i++) { if (cur == null) return undefined; cur = cur[keys[i]]; }
    return cur;
  }
  function val(pp, sc) {
    if (pp.length === 1 && typeof pp[0] !== 'string') return look(pp[0].p, sc);
    var s = '';
    for (var i = 0; i < pp.length; i++) {
      if (typeof pp[i] === 'string') s += pp[i];
      else { var v = look(pp[i].p, sc); s += v == null || v === false ? '' : String(v); }
    }
    return s;
  }

  function build(list, sc, key, out) {
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (n.t === 'x') out.push({ text: String(val(n.v, sc) == null ? '' : val(n.v, sc)) });
      else if (n.t === 'if') { if (n.v && look(n.v.p, sc)) build(n.k, sc, key + '|' + n.id, out); }
      else if (n.t === 'for') {
        var arr = (n.v && look(n.v.p, sc)) || [];
        for (var j = 0; j < arr.length; j++) {
          var v = {}; v[n.as] = arr[j];
          build(n.k, { v: v, up: sc }, key + '|' + n.id + ':' + j, out);
        }
      } else {
        var attrs = {}, on = {};
        for (var a = 0; a < n.a.length; a++) {
          var name = n.a[a][0], x = val(n.a[a][1], sc);
          if (name.length > 2 && name.slice(0, 2) === 'on') { if (typeof x === 'function') on[name.slice(2)] = x; continue; }
          if (x === false || x == null) continue;
          attrs[name] = x === true ? '' : String(x);
        }
        var kids = [];
        build(n.k, sc, '', kids);
        out.push({ tag: n.tag, ns: n.ns, key: key, attrs: attrs, on: on, kids: kids });
      }
    }
    return out;
  }

  function make(v) {
    if (v.text != null) return document.createTextNode(v.text);
    var el = v.ns && v.ns !== 'http://www.w3.org/1999/xhtml' ? document.createElementNS(v.ns, v.tag) : document.createElement(v.tag);
    el._k = v.key; el._a = {};
    update(el, v);
    return el;
  }
  function attrsOf(el) {
    var o = {};
    for (var i = 0; i < el.attributes.length; i++) o[el.attributes[i].name] = el.attributes[i].value;
    return o;
  }
  function same(node, v) {
    if (v.text != null) return node.nodeType === 3;
    if (node.nodeType !== 1 || node.localName !== v.tag) return false;
    if (node._k === undefined) {
      // 미리 그려 둔 화면(검색엔진용)을 그대로 이어받아요.
      node._k = v.key; node._a = attrsOf(node);
      return true;
    }
    return node._k === v.key && node.namespaceURI === (v.ns || node.namespaceURI);
  }
  function update(el, v) {
    var old = el._a, k;
    for (k in old) if (!(k in v.attrs)) el.removeAttribute(k);
    for (k in v.attrs) {
      if (old[k] !== v.attrs[k]) {
        if (k === 'value' && 'value' in el) { if (el.value !== v.attrs[k]) el.value = v.attrs[k]; }
        else el.setAttribute(k, v.attrs[k]);
      }
    }
    el._a = v.attrs;
    var isField = el.localName === 'input' || el.localName === 'textarea';
    el.onclick = v.on.click ? wrap(v.on.click) : null;
    if (isField) el.oninput = v.on.change ? wrap(v.on.change) : null;
    else el.onchange = v.on.change ? wrap(v.on.change) : null;
    patch(el, v.kids);
  }
  function wrap(fn) { return function (e) { return fn(e); }; }
  function patch(parent, vkids) {
    var nodes = parent.childNodes, i;
    for (i = 0; i < vkids.length; i++) {
      var v = vkids[i], node = nodes[i];
      if (node && same(node, v)) {
        if (v.text != null) { if (node.nodeValue !== v.text) node.nodeValue = v.text; }
        else update(node, v);
      } else if (node) parent.replaceChild(make(v), node);
      else parent.appendChild(make(v));
    }
    while (nodes.length > vkids.length) parent.removeChild(parent.lastChild);
  }

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (o) {
    var next = typeof o === 'function' ? o(this.state) : o;
    this.state = Object.assign({}, this.state, next);
    if (this._draw) this._draw();
  };
  window.DCLogic = DCLogic;

  window.HD = {
    mount: function (Comp) {
      var tpl = document.getElementById('tpl');
      var tree = compile(tpl.content);
      var root = document.getElementById('app');
      var c = new Comp({});
      var queued = false;
      function draw() {
        queued = false;
        patch(root, build(tree, { v: c.renderVals(), up: null }, '', []));
      }
      c._draw = function () { if (!queued) { queued = true; Promise.resolve().then(draw); } };
      draw();
      if (typeof c.componentDidMount === 'function') c.componentDidMount();
      setTimeout(function () { HD.prefetchImage(); }, 1500);
      window.addEventListener('pagehide', function () { if (typeof c.componentWillUnmount === 'function') c.componentWillUnmount(); });
    },
    url: function (href) {
      try { return new URL(href || location.pathname, location.href).href.split('#')[0]; } catch (e) { return location.href; }
    },
    share: function (href, title, say) {
      var url = HD.url(href), text = (title || document.title).replace(/^(카드|체험): /, '');
      if (navigator.share) {
        navigator.share({ title: text, text: text + ' — 키오스퍼', url: url }).then(function () { say('보냈어요.'); }, function () { say(''); });
        return;
      }
      HD.copy(href, function (m) { say(m ? '링크를 복사했어요. 카카오톡 대화창에 붙여 넣어 보내세요.' : '복사가 안 됐어요. 주소창의 주소를 직접 복사해 주세요.'); });
    },
    sms: function (href, title, say) {
      var url = HD.url(href), text = (title || document.title).replace(/^(카드|체험): /, '');
      var ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      location.href = 'sms:' + (ios ? '&' : '?') + 'body=' + encodeURIComponent(text + ' ' + url);
      say('문자 앱이 열리면 받는 분을 고르세요.');
    },
    copy: function (href, say) {
      var url = HD.url(href);
      var done = function () { say('링크를 복사했어요. 원하는 곳에 붙여 넣으세요.'); };
      var fallback = function () {
        try {
          var t = document.createElement('textarea');
          t.value = url; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
          document.body.appendChild(t); t.select(); var ok = document.execCommand('copy'); document.body.removeChild(t);
          if (ok) done(); else say('');
        } catch (e) { say(''); }
      };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(done, fallback);
      else fallback();
    },
    imgUrl: function (href) {
      var page = String(href || location.pathname).split('#')[0].split('?')[0].split('/').pop() || 'index.html';
      var name = page.replace(/\.html$/, '');
      return name.indexOf('card-') === 0 ? { url: 'img/' + name + '.jpg', file: '키오스퍼-' + name.slice(5) + '.jpg' } : null;
    },
    _blobs: {},
    prefetchImage: function (href) {
      var it = HD.imgUrl(href);
      if (!it || HD._blobs[it.url] || !window.fetch) return;
      HD._blobs[it.url] = fetch(it.url).then(function (r) { if (!r.ok) throw new Error('no image'); return r.blob(); });
      HD._blobs[it.url].then(function (b) { HD._blobs[it.url + '#done'] = b; }, function () { delete HD._blobs[it.url]; });
    },
    saveImage: function (href, say, send) {
      var it = HD.imgUrl(href);
      if (!it) { say('이 페이지는 저장할 이미지가 없어요.'); return; }
      var mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
      var download = function (blob) {
        var a = document.createElement('a');
        a.href = blob ? URL.createObjectURL(blob) : it.url;
        a.download = it.file;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        say(send ? '이미지를 저장했어요. 카카오톡 대화창에 이 사진을 첨부해 보내세요.' : (mobile ? '이미지가 열리면 길게 눌러 "사진에 저장"을 고르세요.' : '이미지를 저장했어요. 다운로드 폴더에서 확인하세요.'));
      };
      var give = function (blob) {
        var file;
        try { file = new File([blob], it.file, { type: 'image/jpeg' }); } catch (e) { file = null; }
        if (mobile && file && navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file] }).then(function () {
            say(send ? '보냈어요.' : '사진첩에 넣으려면 공유 창에서 "이미지 저장"을 고르세요.');
          }, function (e) {
            if (e && e.name === 'AbortError') say(''); else download(blob);
          });
        } else download(blob);
      };
      var ready = HD._blobs[it.url + '#done'];
      if (ready) { give(ready); return; }
      say('이미지를 준비하고 있어요…');
      HD.prefetchImage(href);
      (HD._blobs[it.url] || Promise.reject()).then(give, function () { download(null); });
    }
  };
})();
