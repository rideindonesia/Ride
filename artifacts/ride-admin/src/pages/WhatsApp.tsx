import { useEffect, useState } from "react";
import { MessageCircle, RefreshCw, Send, ShieldCheck, AlertTriangle, UserRound } from "lucide-react";
import { api, formatDatetime } from "@/lib/api";

type Chat = {
  waId: string;
  displayName: string | null;
  lastMessageAt: string | null;
  lastMessage: string | null;
  lastMessageType: string | null;
  unreadCount: number;
};
type Message = {
  id: number;
  waMessageId: string;
  direction: "inbound" | "outbound";
  messageType: string;
  body: string | null;
  mediaId: string | null;
  timestamp: string;
  status: string;
};
type Status = {
  configured: boolean;
  coexistence: string;
  config: Record<string, boolean>;
  note: string;
};

export default function WhatsApp() {
  const [status, setStatus] = useState<Status | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function loadChats(chooseFirst = false) {
    setError("");
    try {
      const pair = await Promise.all([
        api.get<Status>("/admin/whatsapp/status"),
        api.get<{ chats: Chat[] }>("/admin/whatsapp/chats"),
      ]);
      setStatus(pair[0]);
      setChats(pair[1].chats);
      if (chooseFirst && !selected) setSelected(pair[1].chats[0]?.waId ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat WhatsApp.");
    } finally {
      setLoading(false);
    }
  }

  async function loadMessages(waId: string) {
    try {
      const result = await api.get<{ messages: Message[] }>("/admin/whatsapp/chats/" + encodeURIComponent(waId) + "/messages");
      setMessages(result.messages);
      setChats(current => current.map(chat => chat.waId === waId ? { ...chat, unreadCount: 0 } : chat));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat percakapan.");
    }
  }

  useEffect(() => { void loadChats(true); }, []);
  useEffect(() => {
    if (selected) void loadMessages(selected);
    else setMessages([]);
  }, [selected]);

  async function sendMessage() {
    if (!selected || !draft.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      await api.post("/admin/whatsapp/send", { to: selected, text: draft.trim() });
      setDraft("");
      await loadMessages(selected);
      await loadChats();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pesan gagal dikirim.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <MessageCircle className="text-emerald-600" /> WhatsApp Business
          </h1>
          <p className="text-sm text-slate-500 mt-1">Kotak masuk WhatsApp Business RIDE melalui Cloud API.</p>
        </div>
        <button onClick={() => void loadChats()} className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm">
          <RefreshCw size={16} /> Perbarui
        </button>
      </div>

      {status && (
        <div className={"rounded-xl border p-4 " + (status.configured ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50")}>
          <div className="flex gap-3 items-start">
            {status.configured ? <ShieldCheck className="text-emerald-700 mt-0.5" /> : <AlertTriangle className="text-amber-700 mt-0.5" />}
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{status.configured ? "Konfigurasi dasar tersedia" : "Menunggu pengaturan Meta"}</p>
              <p className="text-sm text-slate-700 mt-1">{status.note}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                {Object.entries(status.config).map(([key, value]) => (
                  <span key={key} className={"rounded-full px-2.5 py-1 text-xs " + (value ? "bg-emerald-100 text-emerald-800" : "bg-white text-slate-600")}>
                    {key.replace(/([A-Z])/g, " $1")}: {value ? "tersedia" : "belum"}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {error && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-[320px_minmax(0,1fr)] gap-4 min-h-[600px]">
        <section className="rounded-xl border bg-white overflow-hidden">
          <div className="px-4 py-3 border-b font-semibold text-slate-800">Percakapan ({chats.length})</div>
          {loading ? <div className="p-6 text-sm text-slate-500">Memuat percakapan...</div> :
            chats.length === 0 ? <div className="p-6 text-center text-sm text-slate-500">Belum ada pesan WhatsApp yang masuk.</div> :
            <div className="divide-y max-h-[650px] overflow-y-auto">
              {chats.map(chat => (
                <button key={chat.waId} onClick={() => setSelected(chat.waId)} className={"w-full text-left p-3 hover:bg-slate-50 " + (selected === chat.waId ? "bg-emerald-50" : "")}>
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-500"><UserRound size={18} /></div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm truncate">{chat.displayName || chat.waId}</div>
                      <div className="text-xs text-slate-500 truncate">{chat.waId}</div>
                    </div>
                    {chat.unreadCount > 0 && <span className="rounded-full bg-emerald-600 text-white text-xs px-2 py-0.5">{chat.unreadCount}</span>}
                  </div>
                  <p className="text-xs text-slate-600 mt-2 truncate">{chat.lastMessage || ("Pesan " + (chat.lastMessageType || "media"))}</p>
                  {chat.lastMessageAt && <p className="text-[11px] text-slate-400 mt-1">{formatDatetime(chat.lastMessageAt)}</p>}
                </button>
              ))}
            </div>
          }
        </section>

        <section className="rounded-xl border bg-white flex flex-col min-h-[600px] overflow-hidden">
          {selected ? (
            <>
              <div className="px-4 py-3 border-b">
                <div className="font-semibold text-slate-900">{chats.find(chat => chat.waId === selected)?.displayName || selected}</div>
                <div className="text-xs text-slate-500">{selected}</div>
              </div>
              <div className="flex-1 p-4 space-y-3 overflow-y-auto bg-slate-50 min-h-[420px]">
                {messages.map(message => (
                  <div key={message.waMessageId} className={"flex " + (message.direction === "outbound" ? "justify-end" : "justify-start")}>
                    <div className={"max-w-[85%] rounded-xl px-3 py-2 shadow-sm " + (message.direction === "outbound" ? "bg-emerald-100 text-slate-900" : "bg-white text-slate-900")}>
                      {message.body ? <p className="text-sm whitespace-pre-wrap break-words">{message.body}</p> :
                        <p className="text-sm text-slate-600">[{message.messageType}{message.mediaId ? " · media ID: " + message.mediaId : ""}]</p>}
                      <div className="text-[10px] text-slate-500 mt-1 text-right">{formatDatetime(message.timestamp)} · {message.status}</div>
                    </div>
                  </div>
                ))}
                {messages.length === 0 && <p className="text-sm text-slate-500 text-center pt-12">Belum ada pesan dalam percakapan ini.</p>}
              </div>
              <div className="border-t p-3">
                <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={3} maxLength={4096} placeholder="Tulis balasan... (balasan teks hanya bisa dikirim dalam jendela layanan 24 jam)" className="w-full rounded-lg border p-3 text-sm outline-none focus:ring-2 focus:ring-emerald-500 resize-y" />
                <div className="flex items-center justify-between gap-3 mt-2">
                  <span className="text-xs text-slate-500">{draft.length}/4096 karakter</span>
                  <button disabled={!draft.trim() || sending || !status?.config.accessToken || !status?.config.phoneNumberId} onClick={() => void sendMessage()} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 text-sm">
                    <Send size={15} /> {sending ? "Mengirim..." : "Kirim balasan"}
                  </button>
                </div>
              </div>
            </>
          ) : <div className="flex-1 flex items-center justify-center text-sm text-slate-500">Pilih percakapan untuk melihat pesan.</div>}
        </section>
      </div>
    </div>
  );
}
