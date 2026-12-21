export type Mark = 'X' | 'O';
export type Role = Mark | 'spectator';
export type Presence = 'here'|'left'|'offline';
export type RoomState = {
  code:string; board:(Mark|null)[]; turn:Mark; starts:Mark;
  status:'waiting'|'playing'|'won'|'draw'|'ended'; winner:Mark|null; winningLine:number[];
  round:number; players:{X:{name:string};O:{name:string}|null};
  score:{X:number;O:number;draw:number}; rematch:{X:boolean;O:boolean};
  spectators:number; revision:number; expiresAt:string;
  presence?: Partial<Record<Mark,Presence>>;
};
export class GameError extends Error { constructor(public status:number,message:string){super(message);} }
export const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
export function outcome(board:(Mark|null)[]){
  for(const line of lines){const mark=board[line[0]];if(mark&&line.every(i=>board[i]===mark))return {winner:mark,line};}
  return {winner:null,line:[] as number[]};
}
export function initialState(code:string,name:string):RoomState {
 return {code,board:Array(9).fill(null),turn:'X',starts:'X',status:'waiting',winner:null,winningLine:[],round:1,players:{X:{name},O:null},score:{X:0,O:0,draw:0},rematch:{X:false,O:false},spectators:0,presence:{X:'here'},revision:1,expiresAt:new Date(Date.now()+86400000).toISOString()};
}
export function play(state:RoomState,role:Role,index:number,round:number):RoomState {
 if(role==='spectator')throw new GameError(403,'Spectators can watch, but only X and O can play.');
 if(round!==state.round)throw new GameError(409,'A new round has started. Your board has been refreshed.');
 if(state.status!=='playing')throw new GameError(409,'This round is not accepting moves.');
 if(role!==state.turn)throw new GameError(409,'It’s the other player’s turn.');
 if(!Number.isInteger(index)||index<0||index>8)throw new GameError(400,'Choose a square on the board.');
 if(state.board[index]!==null)throw new GameError(409,'That square has already been played.');
 const next=structuredClone(state);next.board[index]=role;next.revision++;
 const result=outcome(next.board);
 if(result.winner){next.status='won';next.winner=result.winner;next.winningLine=result.line;next.score[result.winner]++;}
 else if(next.board.every(Boolean)){next.status='draw';next.score.draw++;}
 else next.turn=role==='X'?'O':'X';
 return next;
}
export function voteRematch(state:RoomState,role:Role,round:number):RoomState {
 if(role==='spectator')throw new GameError(403,'Only the two players can start a rematch.');
 if(round!==state.round)throw new GameError(409,'The next round has already started.');
 if(state.status!=='won'&&state.status!=='draw')throw new GameError(409,'Finish this round before requesting a rematch.');
 if(state.rematch[role])return state;
 const next=structuredClone(state);next.rematch[role]=true;next.revision++;
 if(next.rematch.X&&next.rematch.O){next.round++;next.starts=state.starts==='X'?'O':'X';next.turn=next.starts;next.status='playing';next.board=Array(9).fill(null);next.winner=null;next.winningLine=[];next.rematch={X:false,O:false};}
 return next;
}
