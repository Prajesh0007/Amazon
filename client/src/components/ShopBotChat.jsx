import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, SendHorizontal, X } from 'lucide-react';
import api, { messageFrom } from '../api/apiClient';
import { inr, photoAt } from '../lib/format';

const STARTERS = ['Veg dinner under 300', 'Laptop under 60k', 'Book a cab', 'Where is my order?'];

const Message = ({ message, onLeave }) => {
  if (message.from === 'you') return <p className="ml-10 justify-self-end rounded-[12px] rounded-br-[3px] bg-teal px-3.5 py-2 text-paper">{message.text}</p>;
  return (
    <div className="mr-6 grid gap-2">
      <p className={`justify-self-start rounded-[12px] rounded-bl-[3px] bg-haze px-3.5 py-2 ${message.failed ? 'font-semibold text-brick' : ''}`}>{message.text}</p>
      {message.products?.map((product) => (
        <Link key={product._id} to={`/product/${product._id}`} onClick={onLeave} className="flex items-center gap-3 rounded-[10px] border-[1.5px] p-2 hover:border-teal">
          <img src={photoAt(product.images?.[0], 120)} alt="" className="size-13 rounded-[8px] object-cover" />
          <span className="min-w-0"><span className="block truncate font-semibold">{product.name}</span><span className="tabular-nums">{inr(product.price)}</span></span>
        </Link>
      ))}
      {message.link && <Link to={message.link.to} onClick={onLeave} className="btn btn-plain btn-small justify-self-start">{message.link.label}</Link>}
    </div>
  );
};

export default function ShopBotChat() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([{ id: 0, from: 'bot', text: 'Hi, I am ShopBot. Tell me what you need and your budget.' }]);
  const log = useRef(null);
  const input = useRef(null);
  const opener = useRef(null);

  useEffect(() => {
    if (open) log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, open, busy]);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const say = (message) => setMessages((list) => [...list, { id: list.length, ...message }]);
  const send = async (value) => {
    const message = value.trim();
    if (!message || busy) return;
    setText('');
    say({ from: 'you', text: message });
    setBusy(true);
    try {
      const { data } = await api.post('/ai/chat', { message });
      say({ from: 'bot', text: data.reply, products: data.products, link: data.link });
    } catch (error) {
      say({ from: 'bot', text: messageFrom(error), failed: true });
    }
    setBusy(false);
  };
  const close = () => {
    setOpen(false);
    opener.current?.focus();
  };
  // On a phone the panel covers the page, so following a link should reveal it.
  const onLeave = () => window.innerWidth < 640 && setOpen(false);

  return (
    <>
      <button ref={opener} type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="shopbot" className="btn btn-primary fixed bottom-4 right-4 z-30">
        {open ? <X size={20} aria-hidden="true" /> : <MessageCircle size={20} aria-hidden="true" />} <span className="sr-only sm:not-sr-only">{open ? 'Close' : 'Ask ShopBot'}</span>
      </button>
      {open && (
        <section id="shopbot" aria-label="ShopBot" onKeyDown={(event) => event.key === 'Escape' && close()} className="block-card fixed inset-x-3 bottom-20 z-30 flex h-[min(34rem,calc(100dvh-7rem))] flex-col overflow-hidden sm:left-auto sm:right-4 sm:w-96">
          <h2 className="border-b-[1.5px] px-4 py-3 text-xl">ShopBot</h2>
          <div ref={log} role="log" aria-live="polite" className="grid flex-1 content-start gap-3 overflow-y-auto p-4">
            {messages.map((message) => <Message key={message.id} message={message} onLeave={onLeave} />)}
            {busy && <p className="text-soft">Looking through the shops</p>}
            {messages.length === 1 && (
              <div className="flex flex-wrap gap-2">
                {STARTERS.map((starter) => <button key={starter} type="button" className="chip" onClick={() => send(starter)}>{starter}</button>)}
              </div>
            )}
          </div>
          <form
            className="flex gap-2 border-t-[1.5px] p-3"
            onSubmit={(event) => {
              event.preventDefault();
              send(text);
            }}
          >
            <input ref={input} className="input" aria-label="Message to ShopBot" placeholder="What do you need?" maxLength={500} value={text} onChange={(event) => setText(event.target.value)} />
            <button type="submit" disabled={!text.trim() || busy} className="grid w-13 flex-none place-items-center rounded-[10px] bg-taxi text-[#12263a] disabled:opacity-50" aria-label="Send"><SendHorizontal size={20} aria-hidden="true" /></button>
          </form>
        </section>
      )}
    </>
  );
}
