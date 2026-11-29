import { motion } from 'motion/react'
import { ArrowRight, Sparkles } from 'lucide-react'
import { installStages } from '../lib/installation'
import { Providers } from './Providers'
import { useOnboardingController } from '../features/onboarding/useOnboardingController'

export function Onboarding({ onComplete }: { onComplete(): void }) {
  const {
    installation,
    step,
    setStep,
    failure,
    setFailure,
    name,
    setName,
    instructions,
    setInstructions,
    busy,
    details,
    setDetails,
    elapsed,
    view,
    connection,
    index,
    prepare,
    personalize,
    retryConnection,
    pause,
  } = useOnboardingController()
  return (
    <main className={`onboarding setup-${step}`}>
      <header className="setup-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            a
          </span>{' '}
          AndroClaw
        </div>
        <span>SETUP · {index + 1} OF 3</span>
      </header>
      <ol className="setup-stepper" aria-label="Setup progress">
        {['Install', 'Connect', 'Make it yours'].map((label, i) => (
          <li
            className={i < index ? 'complete' : i === index ? 'current' : ''}
            key={label}
            aria-current={i === index ? 'step' : undefined}
          >
            <span aria-hidden="true">{i < index ? '✓' : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <motion.div
        key={step}
        className="onboard-content"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24 }}
      >
        {step === 'welcome' && (
          <>
            <div className="setup-illustration" aria-hidden="true">
              <span className="setup-phone">
                a<span className="setup-phone-dot" />
              </span>
              <span className="setup-orbit">
                <Sparkles size={26} strokeWidth={1.5} />
              </span>
            </div>
            <p className="eyebrow">YOUR ASSISTANT, ON YOUR PHONE</p>
            <h1>
              A little more
              <br />
              <em>headspace.</em>
            </h1>
            <p className="lead">
              A private home for your assistant, with the models you choose.
            </p>
            <div className="setup-facts">
              <div>
                <span aria-hidden="true">01</span>
                <p>
                  <strong>Install once</strong>
                  <small>
                    We prepare the runtime automatically. No terminal or extra
                    app.
                  </small>
                </p>
              </div>
              <div>
                <span aria-hidden="true">02</span>
                <p>
                  <strong>Connect your intelligence</strong>
                  <small>
                    Sign in to a supported provider or bring your own model
                    server.
                  </small>
                </p>
              </div>
              <div>
                <span aria-hidden="true">03</span>
                <p>
                  <strong>Keep your workspace close</strong>
                  <small>
                    Conversations, memory, and settings live in this app.
                  </small>
                </p>
              </div>
            </div>
            <div className="setup-requirements">
              <span>Android 7+</span>
              <span>2 GB free storage</span>
              <span>Reliable internet</span>
            </div>
            <button className="primary wide" onClick={prepare}>
              {installation.setup.bootstrapInstalled
                ? 'Continue installation'
                : 'Set up AndroClaw'}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            <p className="fine-print">
              Your chosen cloud provider receives prompts and relevant context.
              Local storage does not mean local AI inference.
            </p>
          </>
        )}
        {step === 'prepare' && (
          <>
            <p className="eyebrow">A ONE-TIME SETUP</p>
            <h1>
              {failure ? 'Let’s get you moving.' : 'Preparing your workspace'}
            </h1>
            <p className="lead">
              We’re installing the engine that runs on your phone. Your
              completed downloads are kept if setup is interrupted.
            </p>
            <div
              className={`installation-card ${failure ? 'needs-attention' : ''}`}
              aria-live="polite"
            >
              <div className="install-card-heading">
                <span className={failure ? 'status-dot bad' : 'spinner'} />
                <strong>
                  {failure ? 'Installation needs attention' : view.title}
                </strong>
              </div>
              {view.bootstrapProgress !== undefined && (
                <>
                  <progress
                    value={view.bootstrapProgress}
                    max={1}
                    aria-label="Android environment download"
                  />
                  <p className="fine-print">
                    {Math.round(view.bootstrapProgress * 100)}% of environment
                    preparation
                  </p>
                </>
              )}
              <p className="install-time">
                {installation.bootstrap.running
                  ? 'Downloading the private Android environment'
                  : view.stage
                    ? `Component ${view.stage} of ${installStages.length}`
                    : 'Starting the installer'}{' '}
                · {Math.floor(elapsed / 60)}m {elapsed % 60}s on this screen
              </p>
              <ol className="install-checklist">
                <li
                  className={
                    installation.setup.bootstrapInstalled ? 'done' : 'active'
                  }
                >
                  <span>
                    {installation.setup.bootstrapInstalled ? '✓' : '1'}
                  </span>
                  <div>
                    <strong>Private Android environment</strong>
                    <small>
                      Isolated app storage and verified base packages
                    </small>
                  </div>
                </li>
                {installStages.map((label, i) => (
                  <li
                    key={label}
                    className={
                      view.stage > i + 1 || view.ready
                        ? 'done'
                        : installation.setup.bootstrapInstalled &&
                            view.stage === i + 1
                          ? 'active'
                          : ''
                    }
                  >
                    <span>
                      {view.stage > i + 1 || view.ready ? '✓' : i + 2}
                    </span>
                    <div>
                      <strong>{label}</strong>
                      {i === 3 && (
                        <small>
                          The largest download. This step can take several
                          minutes.
                        </small>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            {!failure && (
              <p className="fine-print">
                Keep your phone online. OpenClaw is a large download, so
                progress can stay on one component for a while. We don’t
                estimate a finish time.
              </p>
            )}
            {failure && (
              <button className="primary wide" onClick={prepare}>
                Resume installation <ArrowRight size={17} aria-hidden="true" />
              </button>
            )}
            {view.canPause && !failure && (
              <button className="text-button" onClick={pause}>
                Pause installation
              </button>
            )}
            <button
              className="text-button"
              aria-expanded={details}
              onClick={() => setDetails((value) => !value)}
            >
              {details ? 'Hide' : 'Show'} installation details
            </button>
            {details && (
              <div className="installation-details">
                <p>
                  {installation.run.message ||
                    installation.bootstrap.message ||
                    'Waiting for the installer to report progress…'}
                </p>
                {installation.run.reason && (
                  <p>Reason: {installation.run.reason}</p>
                )}
                {installation.result?.haveMb !== undefined && (
                  <p>
                    Free: {installation.result.haveMb} MB · Required:{' '}
                    {installation.result.needMb} MB
                  </p>
                )}
              </div>
            )}
          </>
        )}
        {step === 'connect' && (
          <>
            <p className="eyebrow">CHOOSE HOW YOUR ASSISTANT THINKS</p>
            <h1>Connect a provider</h1>
            <p className="lead">
              Use a supported account, an API key, or a model server of your
              own.
            </p>
            <Providers
              onVerified={() => {
                setFailure('')
                setStep('personalize')
              }}
            />
            {connection.status !== 'ready' && (
              <button
                className="text-button"
                onClick={() => void retryConnection()}
              >
                Retry local connection
              </button>
            )}
          </>
        )}
        {step === 'personalize' && (
          <>
            <p className="eyebrow">MAKE IT YOURS</p>
            <h1>Meet your assistant</h1>
            <p className="lead">
              A name and a few preferences are enough to start. You can change
              them later in Mind.
            </p>
            <label>
              Assistant name
              <input
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              How should it help?
              <textarea
                rows={5}
                value={instructions}
                maxLength={10_000}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </label>
            <button
              className="primary wide"
              disabled={busy}
              onClick={() => void personalize()}
            >
              {busy ? 'Saving…' : 'Save and continue'}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button
              className="text-button"
              disabled={busy}
              onClick={() => setStep('ready')}
            >
              Keep the defaults for now
            </button>
          </>
        )}
        {step === 'ready' && (
          <>
            <div className="setup-ready-symbol" aria-hidden="true">
              ✓
            </div>
            <p className="eyebrow">YOU’RE READY</p>
            <h1>Your workspace is ready</h1>
            <p className="lead">
              Your model is connected. Start a conversation, explore your
              memory, or plan a task.
            </p>
            <button className="primary wide" onClick={onComplete}>
              Open your assistant <ArrowRight size={17} aria-hidden="true" />
            </button>
            <p className="fine-print">
              You can review Android background and battery preferences in
              Settings.
            </p>
          </>
        )}
        {failure && (
          <p className="error" role="alert">
            {failure}
          </p>
        )}
      </motion.div>
      <footer className="onboard-footer">
        OPENCLAW INSIDE · YOUR WORKSPACE, YOUR CHOICE
      </footer>
    </main>
  )
}
