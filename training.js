/* Stella's Boot Camp: training guide content.
   Reward-based methods only, written from the advice of Dogs Trust, the Kennel Club, Battersea,
   RSPCA, AKC and Best Friends (see TRAINING.sources), adapted for a food-mad French bulldog
   who loves tiny pieces of dried salmon. */
window.TRAINING = {
  styles: {
    lure: { icon: '🍣', name: 'Lure & reward', blurb: 'Guide her into position with a piece of salmon, then fade the treat-hand out fast. Quickest start for a food-mad Frenchie.' },
    capture: { icon: '📸', name: 'Capture it', blurb: 'Wait for her to do it on her own, then say "Yes!" and reward. No pressure and no nagging: great for stubborn dogs.' },
    shape: { icon: '👣', name: 'Marker & shaping', blurb: 'Say "Yes!" (or click) for tiny steps towards the goal, and ask for a bit more each time. Builds a dog who thinks for herself.' },
    games: { icon: '🎲', name: 'Games', blurb: 'Turn it into a game the whole family can play. Short, silly, and lots of wins. Best when she\'s not in the mood for "lessons".' },
  },

  // Things she has already nailed.
  badges: [
    { icon: '🦮', name: 'Loose-lead walking', note: 'Walks beautifully on the lead. Passed with honours.' },
    { icon: '🐕', name: 'Friendly with other dogs', note: 'A total pro with other dogs, as long as nobody sneaks up on her.' },
  ],

  skills: [
    {
      id: 'name', icon: '🔔', name: 'Respond to her name', cue: '"Stella!"',
      why: 'Everything starts here. Her name should mean "look at me, something good is coming". It\'s the first step to a good recall too.',
      goals: [
        'Looks at you when you say "Stella" at home, 1 m away, nothing going on (8 out of 10 times)',
        'Looks at you from across the room',
        'Looks at you while she\'s sniffing or chewing a toy at home',
        'Looks at you in the garden',
        'Looks at you on a quiet walk',
        'Looks at you on a walk with another dog in sight (at a distance)',
      ],
      methods: {
        games: [
          '<b>The name game:</b> with a pocket of tiny salmon bits, say "Stella" once in a happy voice.',
          'The instant she looks at you, say <b>"Yes!"</b> and give a piece of salmon.',
          'Do 10 in a row, then stop. Play 2 or 3 times a day.',
          '<b>Name ping-pong:</b> two of you sit apart and take turns saying her name, each rewarding when she looks at them.',
          'Move the game to new rooms, then the garden, then walks.',
        ],
        capture: [
          'Keep salmon in your pocket all day.',
          'Every time she looks at you on her own (a "check-in"), say <b>"Yes!"</b> and reward.',
          'Soon she\'ll be checking in a lot. Now say "Stella" just before you expect her to look, and reward when she does.',
          'Gradually use her name when she\'s less likely to look, like when she\'s sniffing.',
        ],
        shape: [
          'Say her name once. Mark ("Yes!" or click) any reaction at all: an ear twitch or head turn.',
          'After a few goes, only mark a full head turn towards you.',
          'Then only mark eye contact.',
          'Then eye contact held for a second, and so on.',
        ],
        lure: [
          'Hold a piece of salmon at her nose and say "Stella".',
          'Slowly bring the treat up to your eyes. When she looks at your face, say <b>"Yes!"</b> and give it.',
          'After 5 goes, do the same hand movement with an empty hand and reward from the other hand.',
          'Then just say her name, with no hand movement, and reward the look.',
        ],
      },
      tips: [
        'Say her name <b>once</b>. If she doesn\'t look, make a kissy noise or move away, then try again later. Don\'t repeat it.',
        'Her name should always mean good things. Don\'t use it to tell her off, or for things she hates (bath time!). Go and get her instead.',
        'Everyone in the family should use the same happy tone.',
        'Rewards don\'t have to be food forever: once she\'s reliable, mix in fuss, play and praise.',
      ],
      avoid: [
        '"Stella, Stella, STELLA!": repeating it teaches her that her name is background noise.',
        'Using her name when you\'re cross.',
      ],
    },

    {
      id: 'recall', icon: '📣', name: 'Come when called', cue: '"Stella, here!" (or "Come")',
      why: 'The most important safety skill she\'ll ever learn. Build it slowly, from easy to hard, and make coming to you the best thing ever.',
      goals: [
        'Comes to you indoors from 2 m away (8 out of 10 times)',
        'Comes to you from another room',
        'Comes in the garden when nothing is going on',
        'Comes in the garden while she\'s sniffing or has a toy',
        'Comes on a long line (5 to 10 m) in a quiet park',
        'Comes on a long line with mild distractions (people far away)',
        'Comes off-lead in a safe, fenced area',
      ],
      methods: {
        games: [
          '<b>Recall ping-pong:</b> two of you stand apart indoors. Take turns calling "Stella, here!" and throw a party (salmon and fuss) each time she arrives.',
          '<b>Hide and seek:</b> one person holds her while you hide. Call once. When she finds you, give a jackpot of 3 to 5 salmon pieces, one at a time.',
          '<b>Follow me:</b> in the garden, call her and run a few steps <i>away</i> from her. Dogs love to chase, so you become the game.',
          'Stop while she still wants more.',
        ],
        lure: [
          'Indoors, show her a piece of salmon at her nose, say "Stella, here!" and step backwards a few paces so she follows.',
          'Reward right at your feet. Gently hold her collar for a second, then give another treat, so being caught is a good thing.',
          'Say "Off you go!" to release her. Coming back doesn\'t mean the fun stops.',
          'Add distance one step at a time, then move to the garden.',
        ],
        capture: [
          'Whenever she chooses to come over to you on her own, say "Stella, here!" as she arrives, then <b>"Yes!"</b> and reward.',
          'She starts to link the words with running to you.',
          'Then start calling her when she\'s a little way off, but already looking at you.',
        ],
        shape: [
          'Call once. Mark ("Yes!") the moment she turns her head towards you, and toss the treat near your feet.',
          'Next time, wait for a step towards you before marking.',
          'Build up to her coming all the way to you before you mark.',
          'Then add distance and distractions slowly.',
        ],
      },
      tips: [
        '<b>Never call her for something she doesn\'t like</b> (bath, nails, end of the walk, telling off). Go and get her instead, or the cue gets "poisoned".',
        '<b>Always reward when she arrives</b>, even if she took ages. Being cross teaches her that coming back is bad.',
        'Be more interesting than the world: crouch down, clap, sound happy, and move <i>away</i> from her rather than towards her.',
        'On walks, call her back, reward, then let her go again ("call and release"). That way recall doesn\'t always mean the fun ends.',
        'Use a long line (5 to 10 m) on walks until her recall is solid. Don\'t rely on it off-lead too early.',
        'If "come" has been ignored a lot, start fresh with a new word like "Here!" or a whistle.',
      ],
      avoid: [
        'Repeating the cue over and over.',
        'Chasing her: she\'ll think it\'s a brilliant game.',
        'Calling her when you\'re pretty sure she won\'t come. Set her up to win.',
      ],
    },

    {
      id: 'down', icon: '⬇️', name: 'Lie down', cue: '"Down" plus a flat hand moving to the floor',
      why: 'Great for calm in cafés and at the vet, and when visitors arrive. It\'s the start of a proper "settle".',
      goals: [
        'Follows the salmon into a down (5 in a row)',
        'Lies down to the hand signal with no treat in that hand',
        'Lies down to the word "Down" alone',
        'Stays down for 5 seconds before the reward',
        'Lies down in a different room',
        'Lies down on her mat in the garden or a café',
      ],
      methods: {
        lure: [
          'Start with her sitting, on a rug or mat (Frenchies hate cold, hard floors).',
          'Hold salmon at her nose and move it <b>straight down</b> between her front paws, then slowly out along the floor in an "L" shape.',
          'The moment her elbows touch the floor, say <b>"Yes!"</b> and give the treat.',
          'If her bum pops up, try the tunnel trick: sit on the floor with one knee raised and lure her under your leg.',
          'After 5 good goes, make the same movement with an empty hand and reward from the other hand.',
          'Then say "Down" just <i>before</i> the hand signal.',
        ],
        capture: [
          'Sit with her in a quiet, boring room, or on the sofa in the evening when she\'s sleepy.',
          'Every time she lies down on her own, say <b>"Yes!"</b> and toss a treat a little way off so she gets up again.',
          'Wait for the next down. Soon she\'ll be flopping down on purpose.',
          'Once she\'s doing it quickly, say "Down" just as she starts to lie down.',
        ],
        shape: [
          'Mark ("Yes!") and reward her lowering her head towards the floor.',
          'Then only mark her elbows bending.',
          'Then only her chest going down.',
          'Then a full down. Ask for a little more each time, and if she struggles, go back a step.',
        ],
        games: [
          '<b>Mat game:</b> put her mat down. Every time she steps on it, "Yes!" and treat. Then reward sitting on it, then lying on it.',
          '<b>Puppy push-ups:</b> sit, down, sit, down, with a tiny reward for each. Quick and fun.',
          '<b>Down-stay party:</b> count "1… 2…" while she stays down, then reward and release with "Free!".',
        ],
      },
      tips: [
        'Use a soft mat or rug. Comfort makes a big difference for a Frenchie.',
        'Mark the <b>exact moment</b> her elbows touch the floor.',
        'Don\'t push her down: let her work it out.',
        'Only use "Down" for lying down. For jumping up or getting off the sofa, use a different word like "Off".',
        'Give the treat while she\'s still lying down, between her paws, so she learns to stay there.',
      ],
      avoid: [
        'Moving the lure forward too fast: she\'ll stand up and walk after it.',
        '"Down, down, DOWN": say it once and help her succeed.',
      ],
    },

    {
      id: 'surprise', icon: '🫣', name: 'Calm when dogs sneak up', cue: '"Look at that!"',
      why: 'She\'s brilliant with other dogs she can see coming. Being rushed or surprised is rude in dog language, so this is about helping her feel safe, not fixing her.',
      goals: [
        'Happily takes salmon when she sees a dog far away',
        'Plays "Look at that" calmly with dogs at a big distance',
        'Plays it at a medium distance',
        'Takes treats while a dog walks past',
        'Copes with a calm dog approaching when she\'s had a heads-up',
        'Recovers within 30 seconds after a surprise',
      ],
      methods: {
        games: [
          '<b>Look at that:</b> on a walk, the moment she notices a dog in the distance, say <b>"Yes!"</b> and give salmon.',
          'She\'ll start looking at the dog, then back at you for her treat. Mark and reward that look back too.',
          'Once she\'s got it, say "Look at that!" as she spots a dog.',
          'Only play at a distance where she\'s relaxed and still eating. If she won\'t take food, you\'re too close.',
        ],
        capture: [
          'Whenever she sees a dog and stays relaxed, mark it ("Yes!") and reward.',
          'Over time, other dogs start to predict salmon.',
        ],
        shape: [
          '<b>Engage-disengage:</b> mark and reward when she looks at a distant dog.',
          'Then wait a few seconds and mark when she looks away from it by herself.',
          'Slowly, over many walks, close the distance.',
        ],
        lure: [
          '<b>Find it:</b> if a dog appears suddenly, say "Find it!" and scatter a few salmon bits on the ground.',
          'Sniffing for treats calms her down and gives her something to do while the dog passes.',
          'Practise "Find it" at home first, so it\'s already her favourite game.',
        ],
      },
      tips: [
        'Be her lookout: watch for dogs rushing over and put yourself between her and them, or turn away.',
        'Let her see dogs coming from the front. Avoid tight corners and narrow paths where dogs pop out.',
        'It\'s fine to call out "Can you hold your dog, please?" to other owners.',
        'Watch her body: freezing, staring, raised hackles or a stiff tail mean she needs more space.',
        'If she ever snaps or reacts strongly, get help from a qualified behaviourist (APBC or CCAB in the UK) or a reward-based trainer (IMDT, APDT).',
      ],
      avoid: [
        'Telling her off for reacting. She\'s scared, not naughty.',
        'Forcing "say hello". Let her choose.',
      ],
    },
  ],

  // Applies to every skill.
  rules: [
    '<b>Short and sweet:</b> 3 to 5 minute sessions, 2 or 3 times a day, beat one long one.',
    '<b>Train before meals</b>, when she\'s a little bit hungry and the salmon matters more.',
    '<b>Keep it cool:</b> she\'s a flat-faced breed. Train in the shade or indoors, keep water nearby, and stop if she\'s panting hard.',
    '<b>Tiny salmon:</b> pea-sized or smaller. Treats count towards her daily allowance on the Rations tab, so knock a little off her dinner on big training days.',
    '<b>End on a win:</b> finish with something easy she always gets right.',
    '<b>One cue, said once.</b> Then help her succeed rather than repeating it.',
    '<b>No telling off.</b> Frenchies shut down with harsh corrections. Ignore mistakes and reward what you want.',
    '<b>Same words from everyone</b> (see the cue list below), or she\'ll never know what anyone means.',
  ],

  // The family's agreed words, so Stella hears the same thing from everyone.
  cues: [
    ['Yes!', 'That\'s it! A treat is coming (the marker)'],
    ['Stella', 'Look at me'],
    ['Stella, here!', 'Come to me'],
    ['Down', 'Lie down'],
    ['Off', 'Get off the sofa, or stop jumping up'],
    ['Free!', 'You can move now'],
    ['Find it!', 'Sniff out the treats on the floor'],
    ['Look at that!', 'Yes, there\'s a dog. Look, then look back at me'],
    ['Finished', 'Training\'s over'],
  ],

  sources: [
    ['Dogs Trust: recall training', 'https://www.dogstrust.org.uk/help-advice/training/recall-training'],
    ['Dogs Trust: teaching their name', 'https://www.dogstrust.org.uk/dog-advice/training/basics/name-training'],
    ['The Kennel Club: responding to their name', 'https://www.thekennelclub.org.uk/training/how-do-i-teach-my-dog-to-respond-to-their-name/'],
    ['Battersea: how to teach recall', 'https://battersea.org.uk/pet-advice/dog-advice/how-teach-your-dog-recall'],
    ['RSPCA: teaching recall', 'https://kb.rspca.org.au/knowledge-base/how-can-i-teach-my-dog-recall-to-come-when-called/'],
    ['AKC: teach your dog to lie down', 'https://www.akc.org/expert-advice/training/teach-your-dog-to-lie-down/'],
    ['AKC: shaping', 'https://www.akc.org/expert-advice/training/training-tips-shaping/'],
    ['Best Friends: "Look at That" training', 'https://bestfriends.org/node/546929'],
    ['PDSA: reward-based training', 'https://www.pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/puppies-dogs/reward-based-training'],
  ],
};
