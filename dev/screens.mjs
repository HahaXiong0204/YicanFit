 export default async function screenTest({size,run,delay,shot,check,errs}){
  await size(390,845);
  for(const page of process.argv.slice(3).length?process.argv.slice(3):['today','lesson','plans','diet','mine']){
   if(page.includes(':'))await run(page.split(':').slice(1).join(':'));else await run(`jumpTo('${page}')`);
   await shot('dev/checks/'+page.split(':')[0]+'.png');
   console.log(page,await run(`[document.documentElement.scrollWidth,document.body.scrollHeight,drawer,document.body.innerText.includes('undefined')]`))
  }
 }
