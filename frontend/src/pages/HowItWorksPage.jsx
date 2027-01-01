// GoArts AI - How booking works, for customers and for artists
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { Navbar, Footer } from '../components/shared';
import PostsSection from '../components/posts/PostsSection';
import { useAuth } from '../context/useAuth';
import { ARTIST_STEPS, CUSTOMER_STEPS } from '../lib/howItWorks';

const GUIDES = {
  customer: {
    steps: CUSTOMER_STEPS,
    intro: 'Five steps from finding an artist to the last song. You pay nothing until an artist gives you a price.',
    moneyTitle: 'When you pay',
    moneyText: 'For a show that costs ₹40,000',
    money: [
      ['When you send a request', '₹0'],
      ['To confirm the date', '₹20,000'],
      ['After the show', '₹20,000'],
    ],
    questions: [
      ['Why do you check my ID?', 'So that artists know a real person is booking them. You can look around without one, but you need an approved ID to send a request, post a gig, use the AI tools or pay.'],
      ['What if the artist says no?', 'You have not paid anything at that point, so you can simply ask another artist.'],
      ['What if the show did not happen?', 'Do not confirm it. Nothing more is due until you confirm the show or our team has checked what happened.'],
      ['What if a booking is cancelled after I paid?', 'The booking goes to our team, who review the refund and decide the amount.'],
    ],
    action: ['Find an artist', '/artists'],
    second: ['Post a gig', '/events?post=true'],
  },
  artist: {
    steps: ARTIST_STEPS,
    intro: 'Five steps from creating your profile to playing the show. You set your own price.',
    moneyTitle: 'What you earn',
    moneyText: 'For a show that costs ₹40,000 on the Free plan',
    money: [
      ['The customer pays', '₹40,000'],
      ['GoArts keeps 20%', '₹8,000'],
      ['Your share', '₹32,000'],
    ],
    questions: [
      ['Can I keep more of each booking?', 'Yes. GoArts keeps 20% on the Free plan, 15% on Basic, 12% on Pro and 10% on Elite.'],
      ['Why is my profile not visible yet?', 'Famous and established artists are checked by our team before their profile goes live.'],
      ['How do I know the customer has paid?', 'Each payment shows on your booking with a receipt. It has the same number as the one the customer gets.'],
      ['What if the customer does not confirm the show?', 'We remind them after a day. After three days our team checks with both of you and decides.'],
      ['What if I cannot make it?', 'Cancel the booking from your account as early as you can, so that the customer can find someone else.'],
    ],
    action: ['Join as an artist', '/register?role=artist'],
    second: ['See open gigs', '/events'],
  },
};

export default function HowItWorksPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const who = GUIDES[params.get('for')] ? params.get('for') : user?.role === 'artist' ? 'artist' : 'customer';
  const guide = GUIDES[who];
  const action = user?.role === 'artist' && who === 'artist' ? ['Open your account', '/artist/dashboard'] : guide.action;

  return (
    <div className="how">
      <Navbar />
      <header className="how__header">
        <div className="container">
          <h1>How it works</h1>
          <p>{guide.intro}</p>
          <div className="how__switch" role="group" aria-label="Show the steps for">
            {[['customer', 'I want to book'], ['artist', 'I am an artist']].map(([id, label]) => (
              <button key={id} type="button" aria-pressed={who === id} className={who === id ? 'active' : ''} onClick={() => setParams({ for: id }, { replace: true })}>{label}</button>
            ))}
          </div>
        </div>
      </header>

      <main className="container how__body">
        <ol className="how__steps">
          {guide.steps.map(({ title, text }, i) => (
            <li key={title}>
              <span className="how__number" aria-hidden="true">{i + 1}</span>
              <div>
                <h2>{title}</h2>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>

        <aside className="how__side">
          <section className="how__money" aria-labelledby="how-money">
            <h2 id="how-money">{guide.moneyTitle}</h2>
            <p>{guide.moneyText}</p>
            <dl>
              {guide.money.map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{amount}</dd></div>)}
            </dl>
          </section>
          <section aria-labelledby="how-questions">
            <h2 id="how-questions">Good to know</h2>
            {guide.questions.map(([q, a]) => (
              <details key={q}>
                <summary>{q} <ChevronDown size={18} /></summary>
                <p>{a}</p>
              </details>
            ))}
          </section>
          <div className="how__actions">
            <Link to={action[1]} className="btn btn-hot btn-lg">{action[0]}</Link>
            <Link to={guide.second[1]} className="btn btn-secondary btn-lg">{guide.second[0]}</Link>
          </div>
        </aside>
      </main>
      <PostsSection id="how-posts" title="From GoArts" text="News, posters and reels from our team." from="goarts" band />
      <Footer />
    </div>
  );
}
