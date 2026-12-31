import { type FormEvent, useState } from 'react';
import { usePageMeta } from '../lib/router';

export function ContactPage() {
  usePageMeta(
    'Contact & Feedback — STUDY GUIDE',
    'Report bugs, request features, or reach the STUDY GUIDE repository maintainers.'
  );

  const [name, setName] = useState('');
  const [topic, setTopic] = useState('bug');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [prepared, setPrepared] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setPrepared(false);

    if (message.trim().length < 10) {
      setError('Please enter at least 10 characters describing your question or feedback.');
      return;
    }
    setPrepared(true);
  };

  const formattedBody = `Topic: ${topic}\nFrom: ${name.trim() || 'Anonymous'}\n\n${message.trim()}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedBody);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="micro-label micro-label-red">01 — Contact</span>
          <h1>Found a Bug or Have an Idea?</h1>
          <p>
            Study Guide is developed in the open on GitHub. Because this site does not run a
            contact-form database, submitting below formats your note to copy or paste directly into
            a GitHub issue.
          </p>
        </div>
      </section>

      <section className="section band-charcoal">
        <div className="container-narrow">
          <div className="workspace-panel">
            <form className="form-stack" onSubmit={handleSubmit} noValidate>
              <div>
                <label htmlFor="contact-name" className="field-label" style={{ marginBottom: 8 }}>
                  Name (optional)
                </label>
                <input
                  id="contact-name"
                  type="text"
                  className="text-input"
                  placeholder="Your name or handle"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                />
              </div>

              <div>
                <label htmlFor="contact-topic" className="field-label" style={{ marginBottom: 8 }}>
                  Topic
                </label>
                <select
                  id="contact-topic"
                  className="select-input"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                >
                  <option value="bug">Bug report</option>
                  <option value="feature">Feature request</option>
                  <option value="extension">Chrome extension / Google Docs</option>
                  <option value="security">Security or privacy question</option>
                </select>
              </div>

              <div>
                <label htmlFor="contact-message" className="field-label" style={{ marginBottom: 8 }}>
                  Message
                </label>
                <textarea
                  id="contact-message"
                  className="text-area"
                  style={{ minHeight: 150 }}
                  placeholder="Describe the issue, expected behavior, or suggestion..."
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (error) setError('');
                  }}
                  maxLength={2000}
                  aria-invalid={Boolean(error)}
                />
                {error && <div className="form-error" role="alert">{error}</div>}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                <button type="submit" className="btn btn-primary">
                  Prepare Summary
                </button>
                <a
                  href="https://github.com/driveid1310-ship-it/STUDY-GUIDE/issues/new"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary"
                >
                  Open GitHub Issues ↗
                </a>
              </div>
            </form>

            {prepared && (
              <div className="callout callout-accent" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <strong>Ready to share (not transmitted to any server):</strong>
                <div className="demo-prompt-box">{formattedBody}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopy}>
                    {copied ? 'Copied' : 'Copy Summary'}
                  </button>
                  <a
                    href="https://github.com/driveid1310-ship-it/STUDY-GUIDE/issues/new"
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary btn-sm"
                  >
                    Paste into GitHub Issue ↗
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
