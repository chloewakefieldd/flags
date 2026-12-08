const tabs={'Question type':'Question Style','Region':'Region','Practice mode':'Practice mode','Exam length':'Practice mode','Multiple-choice difficulty':'Difficulty','Spelling':'Difficulty'};
export async function selectSetting(page,label,value){
  const dialog=page.getByRole('dialog',{name:'Practice settings'});
  const tab=dialog.getByRole('tab',{name:tabs[label],exact:true});
  if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
  const group=dialog.getByRole('radiogroup',{name:label,exact:true});
  const input=group.locator('input[type="radio"][value="'+value+'"]');
  if(!await input.isChecked())await input.locator('..').click();
  if(!await input.isChecked())throw Error('Setting was not selected: '+label+'='+value);
}
