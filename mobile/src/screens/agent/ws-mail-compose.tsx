// The mailbox composer (compose() in app/shared/dmail.js :394-470) as a full-screen page. A phone shows one composer at a
// time (the web allows two side by side). Rich text is our own static editor page in a WebView — JavaScript on, nothing
// remote, every navigation blocked — talking to the app by postMessage; the toolbar is native. The editor runs the web's
// own cleanHtml allow-list, so what it hands back (and what is saved and sent) is already rebuilt from that list.
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';

import { CpBtn } from '@/components/cp';
import { Field, Sheet } from '@/components/cpx';
import { toast } from '@/components/toast';
import { dmailContacts, pickMailFiles, type MailAddr } from '@/lib/agent-mail';
import { w } from '@/theme/cp';

import { useWx } from './kit';
import { EMAIL_RE, escHtml, fmtSize, htmlToText, MIc, SigView, type Draft, type MailStore } from './ws-mail-kit';
import { confirmBox, ErrLine, useAsk } from './ws-kit';

const MAX = 15 * 1048576;

// ---------------------------------------------------------------- the editor page (no remote content; scripts are ours)
function editorPage(init: string, c: { ink: string; ph: string; link: string; q: string }) {
  const j = JSON.stringify(init).replace(/</g, '\\u003c');
  return (
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">' +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:\">" +
    '<style>html,body{margin:0;background:transparent}body{font:16px/1.55 -apple-system,Roboto,Arial,sans-serif;color:' +
    c.ink +
    '}#ed{min-height:200px;padding:12px 16px 18px;outline:0;overflow-wrap:anywhere;-webkit-user-select:text}#ed:empty:before{content:attr(data-ph);color:' +
    c.ph +
    '}#ed a{color:' +
    c.link +
    '}#ed blockquote{border-left:3px solid ' +
    c.q +
    ';margin:6px 0;padding-left:12px}</style></head><body>' +
    '<div id="ed" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Message" data-ph="Write your message…"></div><script>(function(){' +
    'var OK={B:1,STRONG:1,I:1,EM:1,U:1,BR:1,P:1,DIV:1,UL:1,OL:1,LI:1,BLOCKQUOTE:1,A:1,SPAN:1};' +
    'function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c];});}' +
    // cleanHtml (dmail.js :164) — word for word
    'function clean(root){var out=[];(function walk(n){n.childNodes.forEach(function(c){if(c.nodeType===3){out.push(esc(c.nodeValue));return;}if(c.nodeType!==1)return;var t=c.tagName;if(t==="SCRIPT"||t==="STYLE")return;if(!OK[t]){walk(c);return;}if(t==="BR"){out.push("<br>");return;}var a="";if(t==="A"){var u=c.getAttribute("href")||"";if(/^(https?:|mailto:|tel:)/i.test(u))a=" href=\\""+esc(u)+"\\" target=\\"_blank\\" rel=\\"noopener\\"";}var g=t.toLowerCase();out.push("<"+g+a+">");walk(c);out.push("</"+g+">");});})(root);return out.join("");}' +
    'var ed=document.getElementById("ed"),range=null,lastH=0;' +
    'function post(o){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o));}' +
    'function h(){var v=Math.ceil(ed.getBoundingClientRect().height);if(v!==lastH){lastH=v;post({t:"h",h:v});}}' +
    'function emit(t){post({t:t||"input",html:clean(ed),text:ed.innerText||""});h();}' +
    'ed.addEventListener("input",function(){emit();});' +
    'ed.addEventListener("paste",function(e){e.preventDefault();var t=(e.clipboardData||window.clipboardData).getData("text/plain");document.execCommand("insertText",false,t);});' +
    'document.addEventListener("selectionchange",function(){var s=getSelection();if(s.rangeCount&&ed.contains(s.anchorNode))range=s.getRangeAt(0).cloneRange();});' +
    'window.__cmd=function(cmd,val){ed.focus();if(range){var s=getSelection();s.removeAllRanges();s.addRange(range);}document.execCommand(cmd,false,val);emit();};' +
    'window.__focus=function(){ed.focus();};' +
    'var tpl=document.createElement("template");tpl.innerHTML=' +
    j +
    ';ed.innerHTML=clean(tpl.content);emit("ready");' +
    'if(window.ResizeObserver)new ResizeObserver(h).observe(ed);' +
    '})();</script></body></html>'
  );
}
const EDIT_NAV = (e: { url: string }) => e.url === 'about:blank';

/** chipField (:427) — To / Cc / Bcc */
function ChipField({
  label,
  list,
  onChange,
  store,
  me,
  extra,
  focusKey,
}: {
  label: string;
  list: MailAddr[];
  onChange: (l: MailAddr[]) => void;
  store: MailStore;
  me: string;
  extra?: ReactNode;
  focusKey?: number;
}) {
  const { p, x, dark } = useWx();
  const [txt, setTxt] = useState('');
  const [found, setFound] = useState<MailAddr[]>([]);
  const st = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inp = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(
    () => () => {
      if (st.current) clearTimeout(st.current);
    },
    [],
  );
  useEffect(() => {
    if (focusKey) inp.current?.focus();
  }, [focusKey]);
  const add = (raw: string, name?: string) => {
    const next = list.slice();
    String(raw || '')
      .split(/[,;\s]+/)
      .map((v) => v.trim().replace(/^<|>$/g, ''))
      .filter(Boolean)
      .forEach((e) => {
        e = e.toLowerCase();
        if (!next.some((c) => c.email === e)) next.push({ email: e, name: name || '' });
      });
    setTxt('');
    setFound([]);
    onChange(next);
  };
  const look = (q: string) => {
    if (st.current) clearTimeout(st.current);
    if (q.trim().length < 2) return setFound([]);
    st.current = setTimeout(async () => {
      try {
        const acc = store.S.acc;
        if (!acc) return;
        const r = await dmailContacts(acc.id, q.trim());
        setFound(((r && r.rows) || []).filter((c) => c.email !== me && !list.some((a) => a.email === c.email)));
      } catch {}
    }, 200);
  };
  const onText = (v: string) => {
    // a typed or pasted separator (comma, semicolon, space) turns what is before it into chips
    if (/[,;\s]/.test(v)) {
      const parts = v.split(/[,;\s]+/);
      const rest = /[,;\s]$/.test(v) ? '' : parts.pop() || '';
      if (parts.filter(Boolean).length) {
        add(parts.join(','));
        setTxt(rest);
        look(rest);
        return;
      }
    }
    setTxt(v);
    look(v);
  };
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: p.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 6, paddingHorizontal: 16, minHeight: 48 }}>
        <Text style={{ paddingTop: 11, fontFamily: w[400], fontSize: 14, color: x.ink3 }}>{label}</Text>
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'center', minWidth: 0 }}>
          {list.map((c, i) => {
            const bad = !EMAIL_RE.test(c.email);
            return (
              <View
                key={c.email + i}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 2,
                  maxWidth: '100%',
                  borderRadius: 999,
                  borderWidth: 1,
                  paddingLeft: 10,
                  backgroundColor: bad ? 'rgba(239,68,68,0.15)' : 'rgba(8,131,247,0.14)',
                  borderColor: bad ? 'rgba(239,68,68,0.5)' : 'rgba(8,131,247,0.35)',
                }}
              >
                <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: w[700], fontSize: 13, color: bad ? x.danger : dark ? '#d6e9ff' : '#0A4F9A' }}>
                  {c.name || c.email}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Remove ' + c.email}
                  onPress={() => onChange(list.filter((_, k) => k !== i))}
                  hitSlop={8}
                  style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}
                >
                  <MIc name="x" size={12} color={bad ? x.danger : x.ink2} />
                </Pressable>
              </View>
            );
          })}
          <TextInput
            ref={inp}
            value={txt}
            onChangeText={onText}
            accessibilityLabel={label}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            keyboardType="email-address"
            submitBehavior="submit"
            onSubmitEditing={() => {
              if (found.length) add(found[0].email, found[0].name);
              else if (txt.trim()) add(txt);
            }}
            onKeyPress={(e) => {
              if (e.nativeEvent.key === 'Backspace' && !txt && list.length) onChange(list.slice(0, -1));
            }}
            onBlur={() =>
              setTimeout(() => {
                if (txt.trim()) add(txt);
                setFound([]);
              }, 150)
            }
            selectionColor="#0883F7"
            style={{ flexGrow: 1, minWidth: 120, minHeight: 36, paddingVertical: 6, fontFamily: w[400], fontSize: 16, color: x.ink }}
          />
        </View>
        {extra}
      </View>
      {found.length ? (
        <View style={{ marginHorizontal: 16, marginBottom: 8, borderRadius: 12, borderWidth: 1, borderColor: p.line, overflow: 'hidden', backgroundColor: x.panel }}>
          {found.map((c) => (
            <Pressable
              key={c.email}
              accessibilityRole="button"
              onPress={() => add(c.email, c.name)}
              style={({ pressed }) => ({
                minHeight: 44,
                justifyContent: 'center',
                paddingHorizontal: 14,
                paddingVertical: 8,
                backgroundColor: pressed ? 'rgba(8,131,247,0.2)' : 'transparent',
              })}
            >
              <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 14, color: x.ink }}>
                {c.name || c.email}
                {c.name ? <Text style={{ fontFamily: w[400], fontSize: 12.5, color: x.ink3 }}>{'  ' + c.email}</Text> : null}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** a toolbar button (.dm-tb .dm-ib) */
function Tb({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const { x } = useWx();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={2}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? x.panel : 'transparent' })}
    >
      <MIc name={icon} size={19} color={x.ink2} />
    </Pressable>
  );
}

/** Insert link: the web's window.prompt as a sheet — http(s)/mailto links only */
function LinkSheet({ onDone }: { onDone: (u: string | null) => void }) {
  const [u, setU] = useState('');
  const [err, setErr] = useState('');
  const ok = () => {
    const v = u.trim();
    if (!/^(https?:|mailto:)/i.test(v)) return setErr('Use a link that starts with https://, http:// or mailto:');
    onDone(v);
  };
  return (
    <Sheet title="Insert link" onClose={() => onDone(null)}>
      <Field
        value={u}
        onChangeText={(v) => {
          setErr('');
          setU(v);
        }}
        placeholder="Link address (https://…)"
        accessibilityLabel="Link address (https://…)"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        autoFocus
        onSubmitEditing={ok}
      />
      <ErrLine msg={err} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn title="Cancel" ghost onPress={() => onDone(null)} style={{ flex: 1 }} />
        <CpBtn title="Insert link" onPress={ok} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

export function Composer({ d, store }: { d: Draft; store: MailStore }) {
  const { p, x, dark } = useWx();
  const ins = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  useSyncExternalStore(d.sub, d.version);
  const acc = store.S.acc;
  const me = acc ? acc.address : '';
  const [askNode, ask] = useAsk();
  const [link, setLink] = useState(false);
  const [showCc, setShowCc] = useState(() => d.cc.length > 0);
  const [showBcc, setShowBcc] = useState(() => d.bcc.length > 0);
  const [ccFocus, setCcFocus] = useState(0);
  const [bccFocus, setBccFocus] = useState(0);
  const [edH, setEdH] = useState(220);
  // dmail.js :469 — the cursor starts in To when there is nobody to send to yet, else in the message
  const [toFocus] = useState(() => (d.to.length ? 0 : 1));
  // WebView<P> types its props as WebViewProps & P, so P must not stay `undefined` (that makes them never)
  const ed = useRef<WebView<object>>(null);
  // the editor page is built once, from the draft's body (a theme switch while writing keeps the page's first colours)
  const [src] = useState(() => ({
    html: editorPage(d.html || d.initHtml, {
      ink: dark ? '#EAF1FB' : '#10223B',
      ph: dark ? '#5C6F8F' : '#757575',
      link: dark ? '#5fb0ff' : '#0A6FD6',
      q: dark ? 'rgba(255,255,255,0.2)' : '#d1d5db',
    }),
    baseUrl: 'about:blank',
  }));
  // browser preview: a plain text box; its text becomes simple HTML with line breaks
  const [plain, setPlain] = useState(() => d.text || htmlToText(d.html || d.initHtml));
  useEffect(() => {
    if (Platform.OS === 'web' && !d.html && plain) d.setBodyQuiet(escHtml(plain).replace(/\n/g, '<br>'), plain);
  }, [d, plain]);
  const title = d.subject || 'New message';
  const web = Platform.OS === 'web';

  const exec = (cmd: string, val?: string) => ed.current?.injectJavaScript('window.__cmd(' + JSON.stringify(cmd) + ',' + JSON.stringify(val ?? null) + ');true;');
  const onMsg = (e: WebViewMessageEvent) => {
    let m: any = null;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (!m) return;
    if (m.t === 'h') setEdH(Math.max(220, Math.min(Number(m.h) || 0, height * 0.55)));
    else if (m.t === 'ready') {
      d.setBodyQuiet(String(m.html || ''), String(m.text || ''));
      if (d.to.length) ed.current?.injectJavaScript('window.__focus();true;');
    } else if (m.t === 'input') d.set({ html: String(m.html || ''), text: String(m.text || '') });
  };
  const addFiles = async () => {
    try {
      const list = await pickMailFiles();
      const files = d.files.slice();
      for (const f of list) {
        const total = files.reduce((s, y) => s + y.size, 0) + f.size;
        if (total > MAX) {
          toast('Attachments are limited to 15 MB per email');
          break;
        }
        files.push(f);
      }
      if (files.length !== d.files.length) d.set({ files });
    } catch (e: any) {
      toast((e && e.message) || 'Something went wrong');
    }
  };
  const send = async () => {
    const all = d.to.concat(d.cc, d.bcc);
    if (!all.length) {
      toast('Add at least one recipient');
      return;
    }
    const bad = all.find((c) => !EMAIL_RE.test(c.email));
    if (bad) {
      toast('“' + bad.email + '” is not a valid email address');
      return;
    }
    if (!d.subject.trim() && !(await confirmBox(ask, 'Send without a subject?', 'Send this message without a subject?', 'Send'))) return;
    store.send(d);
  };
  const close = () => store.closeDraft(d);
  const ccLinks = (
    <View style={{ flexDirection: 'row', gap: 2, paddingTop: 2 }}>
      {!showCc ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setShowCc(true);
            setCcFocus((n) => n + 1);
          }}
          style={{ minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: w[700], fontSize: 14, color: x.link }}>Cc</Text>
        </Pressable>
      ) : null}
      {!showBcc ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setShowBcc(true);
            setBccFocus((n) => n + 1);
          }}
          style={{ minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: w[700], fontSize: 14, color: x.link }}>Bcc</Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: dark ? '#0F1E33' : '#FFFFFF', paddingTop: ins.top }}>
        {/* .dm-ch — title, Send (phone), Save and close */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 6, paddingRight: 12, height: 56, borderBottomWidth: 1, borderBottomColor: p.line }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save and close"
            onPress={close}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <MIc name="x" size={20} color={x.ink2} />
          </Pressable>
          <Text numberOfLines={1} accessibilityRole="header" style={{ flex: 1, fontFamily: w[800], fontSize: 16, color: x.ink }}>
            {title}
          </Text>
          <CpBtn title="Send" icon="send" size="sm" onPress={send} />
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 16 }}>
            <ChipField label="To" list={d.to} onChange={(l) => d.set({ to: l })} store={store} me={me} extra={ccLinks} focusKey={toFocus} />
            {showCc ? <ChipField label="Cc" list={d.cc} onChange={(l) => d.set({ cc: l })} store={store} me={me} focusKey={ccFocus} /> : null}
            {showBcc ? <ChipField label="Bcc" list={d.bcc} onChange={(l) => d.set({ bcc: l })} store={store} me={me} focusKey={bccFocus} /> : null}
            <View style={{ borderBottomWidth: 1, borderBottomColor: p.line, paddingHorizontal: 16 }}>
              <TextInput
                value={d.subject}
                onChangeText={(v) => d.set({ subject: v })}
                placeholder="Subject"
                accessibilityLabel="Subject"
                placeholderTextColor={p.placeholder}
                selectionColor="#0883F7"
                style={{ minHeight: 48, fontFamily: w[400], fontSize: 16, color: x.ink }}
              />
            </View>
            {web ? (
              <TextInput
                value={plain}
                onChangeText={(v) => {
                  setPlain(v);
                  d.set({ text: v, html: escHtml(v).replace(/\n/g, '<br>') });
                }}
                multiline
                placeholder="Write your message…"
                accessibilityLabel="Message"
                placeholderTextColor={p.placeholder}
                style={{ minHeight: 220, paddingHorizontal: 16, paddingVertical: 12, textAlignVertical: 'top', fontFamily: w[400], fontSize: 16, lineHeight: 24, color: x.ink }}
              />
            ) : (
              <View style={{ height: edH }}>
                <WebView
                  ref={ed}
                  source={src}
                  onMessage={onMsg}
                  originWhitelist={['*']}
                  onShouldStartLoadWithRequest={EDIT_NAV}
                  javaScriptEnabled
                  domStorageEnabled={false}
                  allowFileAccess={false}
                  setSupportMultipleWindows={false}
                  incognito
                  hideKeyboardAccessoryView
                  keyboardDisplayRequiresUserAction={false}
                  allowsLinkPreview={false}
                  dataDetectorTypes="none"
                  textZoom={100}
                  nestedScrollEnabled
                  style={{ flex: 1, backgroundColor: 'transparent' }}
                />
              </View>
            )}
            {d.files.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
                {d.files.map((f, i) => (
                  <View
                    key={f.uri + i}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      maxWidth: '100%',
                      borderWidth: 1,
                      borderColor: p.line,
                      borderRadius: 12,
                      paddingLeft: 12,
                      paddingVertical: 4,
                      backgroundColor: x.panel,
                    }}
                  >
                    <MIc name="clip" size={16} color={x.ink2} />
                    <View style={{ flexShrink: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 13, color: x.ink }}>
                        {f.name}
                      </Text>
                      <Text style={{ fontFamily: w[400], fontSize: 11.5, color: x.ink3 }}>{fmtSize(f.size)}</Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={'Remove ' + f.name}
                      onPress={() => d.set({ files: d.files.filter((_, k) => k !== i) })}
                      style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <MIc name="x" size={14} color={x.ink2} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}
            {acc && acc.signature_html ? (
              <View style={{ marginHorizontal: 16, marginBottom: 8, padding: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: p.line, borderRadius: 12, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <MIc name="lock" size={11} color={x.ink3} />
                  <Text style={{ fontFamily: w[700], fontSize: 11, letterSpacing: 0.7, textTransform: 'uppercase', color: x.ink3 }}>Company signature — added automatically</Text>
                </View>
                <SigView html={acc.signature_html} />
              </View>
            ) : null}
            {d.quoteHtml ? (
              <View style={{ marginHorizontal: 16, marginBottom: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => d.set({ showQ: !d.showQ }, false)}
                  style={{ minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' }}
                >
                  <Text style={{ fontFamily: w[700], fontSize: 13.5, color: x.link }}>{d.showQ ? 'Hide quoted text' : '••• Show quoted text'}</Text>
                </Pressable>
                {d.showQ ? (
                  <View style={{ borderLeftWidth: 3, borderLeftColor: dark ? 'rgba(255,255,255,0.18)' : '#d1d5db', paddingLeft: 12, paddingVertical: 4 }}>
                    <Text selectable style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19, color: x.ink3 }}>
                      {d.quoteText}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
          {/* .dm-cf — the toolbar, the save status, Discard draft */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 2,
              paddingHorizontal: 6,
              paddingTop: 4,
              paddingBottom: 4 + ins.bottom,
              borderTopWidth: 1,
              borderTopColor: p.line,
              backgroundColor: dark ? '#0F1E33' : '#FFFFFF',
            }}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              style={{ flexShrink: 1 }}
              contentContainerStyle={{ alignItems: 'center' }}
            >
              {web ? null : (
                <>
                  <Tb icon="bold" label="Bold" onPress={() => exec('bold')} />
                  <Tb icon="italic" label="Italic" onPress={() => exec('italic')} />
                  <Tb icon="under" label="Underline" onPress={() => exec('underline')} />
                  <Tb icon="ul" label="Bulleted list" onPress={() => exec('insertUnorderedList')} />
                  <Tb icon="ol" label="Numbered list" onPress={() => exec('insertOrderedList')} />
                  <Tb icon="link" label="Insert link" onPress={() => setLink(true)} />
                </>
              )}
              <Tb icon="clip" label="Attach files" onPress={addFiles} />
            </ScrollView>
            <Text numberOfLines={1} style={{ marginLeft: 'auto', paddingHorizontal: 4, fontFamily: w[400], fontSize: 12, color: x.ink3 }}>
              {d.status}
            </Text>
            <Tb icon="trash" label="Discard draft" onPress={() => store.discardDraft(d)} />
          </View>
        </KeyboardAvoidingView>
        {link ? (
          <LinkSheet
            onDone={(u) => {
              setLink(false);
              if (u) exec('createLink', u);
            }}
          />
        ) : null}
        {askNode}
      </View>
    </Modal>
  );
}
