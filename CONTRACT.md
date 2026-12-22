Backend exports in backend/commerce.ts (or re-export there), async:
init(), close(), createEval(profile):string token (prefix tg_), resolveEval(token):string|undefined user UUID, getProfile(uid):Profile|null, saveProfile(uid,profile):Profile, execute(uid,toolName,args):object (throw Error on failure), history(uid):Array<{role:'user'|'assistant',text:string}>, append(uid,role,text), resetHistory(uid).
Profile fields city,diet,allergens:string[],budget:number,name?,address?,lat?,lng?.
POST /api/eval/token profile -> {token}; Bearer all other endpoints.
GET /api/profile -> {profile:Profile|null}, PUT /api/profile profile -> {profile}
GET /api/history -> {messages:[{role,text}]}, DELETE /api/history clears.
POST /api/tools/:name JSON input -> direct JSON output or HTTP 400 {error:string}
search_restaurants({query?,cuisine?,max_price?,min_rating?,max_eta?,min_spice?,max_spice?,diet?,allergens?,limit?,offset?}) -> {restaurants:Restaurant[],dishes:Dish[]} flat matching lists, default limit 20.
get_menu({restaurant_id}) -> {restaurant:Restaurant,dishes:Dish[]}
All restaurant/dish fields same as dataset except remove description, add eta_minutes and restaurant_name to dishes.
add_to_cart({dish_id,quantity?}), update_cart({dish_id,quantity}) (0 removes), clear_cart({}), view_cart({}) -> {items:(Dish & {dish_id,quantity})[],total:number,eta_minutes:number}
preview_order({}) -> same cart plus {confirmation_id,needs_extra_confirmation:boolean,expires_at}
place_order({confirmation_id,confirm_extra?:boolean}) -> if extra needed and first call return {requires_reconfirmation:true,confirmation_id,total} (new ID), then next call with new id + confirm_extra true returns Order. Regular call -> Order.
track_order({order_id?}), cancel_order({order_id}) -> Order {order_id,items:same as cart,total,status,created_at,eta_minutes}
list_orders({}) -> {orders:Order[]}
GET /api/tracking SSE data: Order each change (fetch Bearer)
POST /api/chat {message:string} -> SSE data: JSON each event {type:'tool',name,args,result} or {type:'text',text:delta} or {type:'error',error:string} or {type:'done', ...metrics}. End with double newline.
backend/agent.ts export async function runAgent({message,profile,history,tools,call,emit}) where tools is SDK listTools().tools [{name,description?,inputSchema}], call(name,args) returns Promise<any> direct result or throws, emit(event) void. I wrap call to emit tool event. Agent emits text only and returns metrics object for done. I persist user/assistant text, you manage confirmation state via previous history or ask me for additional persistence. 
