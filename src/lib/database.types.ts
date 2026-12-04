
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"changed_at": string,"changed_by": string | null,"id": number,"new_row": Json | null,"old_row": Json | null,"row_pk": NonNullable<Json>,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"changed_at"?: string,"changed_by"?: string | null,"id"?: never,"new_row"?: Json | null,"old_row"?: Json | null,"row_pk": NonNullable<Json>,"table_name": string
                  }
                  Update: {
                    "action"?: string,"changed_at"?: string,"changed_by"?: string | null,"id"?: never,"new_row"?: Json | null,"old_row"?: Json | null,"row_pk"?: NonNullable<Json>,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"comments": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"edited_at": string | null,"id": string,"month": string | null,"project_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"edited_at"?: string | null,"id"?: string,"month"?: string | null,"project_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"edited_at"?: string | null,"id"?: string,"month"?: string | null,"project_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "v_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"customers": {
                  Row: {
                    "account": string | null,"created_at": string,"created_by": string | null,"id": string,"name": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "account"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customers_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_attachments": {
                  Row: {
                    "content_type": string | null,"created_at": string,"created_by": string | null,"expense_id": string,"file_name": string,"id": string,"size_bytes": number | null,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_type"?: string | null,"created_at"?: string,"created_by"?: string | null,"expense_id": string,"file_name": string,"id"?: string,"size_bytes"?: number | null,"storage_path": string
                  }
                  Update: {
                    "content_type"?: string | null,"created_at"?: string,"created_by"?: string | null,"expense_id"?: string,"file_name"?: string,"id"?: string,"size_bytes"?: number | null,"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_attachments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_attachments_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_attachments_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "v_expenses"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount_to_invoice": number,"comments": string | null,"contacted_finance": boolean,"cost_in_tableau": boolean,"created_at": string,"created_by": string | null,"description": string,"expense_month": string | null,"id": string,"invoiced": boolean,"invoiced_month": string | null,"link": string | null,"planned_invoice_month": string | null,"project_id": string,"revenue_in_tableau": boolean,"revenue_realized": boolean,"total": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_to_invoice"?: number,"comments"?: string | null,"contacted_finance"?: boolean,"cost_in_tableau"?: boolean,"created_at"?: string,"created_by"?: string | null,"description": string,"expense_month"?: string | null,"id"?: string,"invoiced"?: boolean,"invoiced_month"?: string | null,"link"?: string | null,"planned_invoice_month"?: string | null,"project_id": string,"revenue_in_tableau"?: boolean,"revenue_realized"?: boolean,"total"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "amount_to_invoice"?: number,"comments"?: string | null,"contacted_finance"?: boolean,"cost_in_tableau"?: boolean,"created_at"?: string,"created_by"?: string | null,"description"?: string,"expense_month"?: string | null,"id"?: string,"invoiced"?: boolean,"invoiced_month"?: string | null,"link"?: string | null,"planned_invoice_month"?: string | null,"project_id"?: string,"revenue_in_tableau"?: boolean,"revenue_realized"?: boolean,"total"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "v_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"fiscal_months": {
                  Row: {
                    "closed_at": string | null,"closed_by": string | null,"customer_date": string | null,"month": string,"period_end": string | null,"period_start": string | null,"proforma_date": string | null,"vital_date": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"closed_by"?: string | null,"customer_date"?: string | null,"month": string,"period_end"?: string | null,"period_start"?: string | null,"proforma_date"?: string | null,"vital_date"?: string | null
                  }
                  Update: {
                    "closed_at"?: string | null,"closed_by"?: string | null,"customer_date"?: string | null,"month"?: string,"period_end"?: string | null,"period_start"?: string | null,"proforma_date"?: string | null,"vital_date"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "fiscal_months_closed_by_fkey"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "active": boolean,"auth_user_id": string | null,"created_at": string,"email": string | null,"id": string,"name": string,"role": Database["public"]['Enums']["app_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"auth_user_id"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"name": string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"auth_user_id"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"project_roles": {
                  Row: {
                    "created_at": string,"created_by": string | null,"end_date": string | null,"headcount": number,"hours_per_day": number,"id": string,"project_id": string,"rate": number,"role": string,"sort_order": number,"start_date": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"end_date"?: string | null,"headcount"?: number,"hours_per_day"?: number,"id"?: string,"project_id": string,"rate": number,"role": string,"sort_order"?: number,"start_date"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"end_date"?: string | null,"headcount"?: number,"hours_per_day"?: number,"id"?: string,"project_id"?: string,"rate"?: number,"role"?: string,"sort_order"?: number,"start_date"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_roles_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_roles_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_roles_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "v_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_roles_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "close_date": string | null,"created_at": string,"created_by": string | null,"customer_id": string,"delivery_locs": (string)[],"delivery_model": string | null,"end_date": string | null,"id": string,"name": string,"notes": string | null,"opp_id": string | null,"pm_id": string | null,"ps_id": string | null,"resources": number | null,"sr_manager_id": string | null,"stage": Database["public"]['Enums']["pipeline_stage"] | null,"start_date": string | null,"status": Database["public"]['Enums']["project_status"],"type": Database["public"]['Enums']["project_type"],"updated_at": string,"updated_by": string | null,"value": number | null,"war": boolean,"war_end": string | null,"war_since": string | null,"washed_at": string | null,"win_prob": number | null,"won_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "close_date"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id": string,"delivery_locs"?: (string)[],"delivery_model"?: string | null,"end_date"?: string | null,"id"?: string,"name": string,"notes"?: string | null,"opp_id"?: string | null,"pm_id"?: string | null,"ps_id"?: string | null,"resources"?: number | null,"sr_manager_id"?: string | null,"stage"?: Database["public"]['Enums']["pipeline_stage"] | null,"start_date"?: string | null,"status"?: Database["public"]['Enums']["project_status"],"type"?: Database["public"]['Enums']["project_type"],"updated_at"?: string,"updated_by"?: string | null,"value"?: number | null,"war"?: boolean,"war_end"?: string | null,"war_since"?: string | null,"washed_at"?: string | null,"win_prob"?: number | null,"won_at"?: string | null
                  }
                  Update: {
                    "close_date"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string,"delivery_locs"?: (string)[],"delivery_model"?: string | null,"end_date"?: string | null,"id"?: string,"name"?: string,"notes"?: string | null,"opp_id"?: string | null,"pm_id"?: string | null,"ps_id"?: string | null,"resources"?: number | null,"sr_manager_id"?: string | null,"stage"?: Database["public"]['Enums']["pipeline_stage"] | null,"start_date"?: string | null,"status"?: Database["public"]['Enums']["project_status"],"type"?: Database["public"]['Enums']["project_type"],"updated_at"?: string,"updated_by"?: string | null,"value"?: number | null,"war"?: boolean,"war_end"?: string | null,"war_since"?: string | null,"washed_at"?: string | null,"win_prob"?: number | null,"won_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_pm_id_fkey"
      columns: ["pm_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_sr_manager_id_fkey"
      columns: ["sr_manager_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"revenue_months": {
                  Row: {
                    "actual": number | null,"created_at": string,"created_by": string | null,"gp_pct": number | null,"month": string,"project_id": string,"projected": number | null,"projected_override": number | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actual"?: number | null,"created_at"?: string,"created_by"?: string | null,"gp_pct"?: number | null,"month": string,"project_id": string,"projected"?: number | null,"projected_override"?: number | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "actual"?: number | null,"created_at"?: string,"created_by"?: string | null,"gp_pct"?: number | null,"month"?: string,"project_id"?: string,"projected"?: number | null,"projected_override"?: number | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "revenue_months_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revenue_months_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revenue_months_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "v_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revenue_months_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"revenue_targets": {
                  Row: {
                    "amount": number,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"year": number
                  }
                  Update: {
                    "amount"?: number,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "v_expenses": {
                  Row: {
                    "account": string | null,"amount_to_invoice": number,"attachment_count": number | null,"comments": string | null,"contacted_finance": boolean,"cost_in_tableau": boolean,"created_at": string,"created_by": string | null,"customer_name": string,"description": string,"expense_month": string | null,"id": string,"invoiced": boolean,"invoiced_month": string | null,"link": string | null,"planned_invoice_month": string | null,"pm_name": string | null,"project_id": string,"project_name": string,"project_type": Database["public"]['Enums']["project_type"],"ps_id": string | null,"revenue_in_tableau": boolean,"revenue_realized": boolean,"sr_manager_name": string | null,"status": string | null,"total": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "expenses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "v_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"v_project_month": {
                  Row: {
                    "actual": number | null,"customer_id": string,"effective_projection": number | null,"forecast": number | null,"gp_pct": number | null,"is_closed": boolean | null,"is_confirmed": boolean | null,"month": string,"month_no": number | null,"pm_id": string | null,"project_id": string,"projected": number | null,"projected_override": number | null,"sr_manager_id": string | null,"stage": Database["public"]['Enums']["pipeline_stage"] | null,"status": Database["public"]['Enums']["project_status"],"type": Database["public"]['Enums']["project_type"],"win_prob": number | null,"year": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "projects_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_pm_id_fkey"
      columns: ["pm_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_sr_manager_id_fkey"
      columns: ["sr_manager_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revenue_months_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revenue_months_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "v_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"v_projects": {
                  Row: {
                    "account": string | null,"close_date": string | null,"created_at": string,"created_by": string | null,"customer_id": string,"customer_name": string,"delivery_locs": (string)[],"delivery_model": string | null,"end_date": string | null,"id": string,"is_confirmed": boolean | null,"name": string,"notes": string | null,"opp_id": string | null,"pm_id": string | null,"pm_name": string | null,"ps_id": string | null,"resources": number | null,"resources_effective": number | null,"role_count": number | null,"sr_manager_id": string | null,"sr_manager_name": string | null,"stage": Database["public"]['Enums']["pipeline_stage"] | null,"start_date": string | null,"status": Database["public"]['Enums']["project_status"],"type": Database["public"]['Enums']["project_type"],"updated_at": string,"updated_by": string | null,"value": number | null,"war": boolean,"war_days": number | null,"war_days_left": number | null,"war_end": string | null,"war_since": string | null,"war_urgency": string | null,"washed_at": string | null,"win_prob": number | null,"won_at": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "projects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_pm_id_fkey"
      columns: ["pm_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_sr_manager_id_fkey"
      columns: ["sr_manager_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "calc_role_projections":
{ Args: { "p_project_id": string }; Returns: {
              "amount": number,"month": string
            }[]
                           },
"current_profile_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"default_win_prob":
{ Args: { "p_stage": Database["public"]['Enums']["pipeline_stage"] }; Returns: number
                           },
"fiscal_calendar":
{ Args: { "p_year": number }; Returns: {
              "closed_at": string,"closed_by": string,"customer_date": string,"month": string,"period_end": string,"period_start": string,"proforma_date": string,"source": string,"vital_date": string
            }[]
                           },
"fiscal_period":
{ Args: { "p_month": string }; Returns: Record<string, unknown>
                           },
"last_saturday":
{ Args: { "p_month": string }; Returns: string
                           },
"replace_project_roles":
{ Args: { "p_project_id": string,"p_roles": Json }; Returns: {
              "created_at": string,
"created_by": string | null,
"end_date": string | null,
"headcount": number,
"hours_per_day": number,
"id": string,
"project_id": string,
"rate": number,
"role": string,
"sort_order": number,
"start_date": string | null,
"updated_at": string,
"updated_by": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "project_roles"
        isOneToOne: false
        isSetofReturn: true
      } },
"save_actuals":
{ Args: { "p_rows": Json }; Returns: number
                           },
"save_projections":
{ Args: { "p_months": Json,"p_project_id": string }; Returns: number
                           },
"workdays":
{ Args: { "p_from": string,"p_to": string }; Returns: number
                           }
          }
          Enums: {
            "app_role": "admin"|"finance"|"manager"|"viewer","pipeline_stage": "Proposing"|"Solutioning"|"Negotiating"|"Won"|"Wash","project_status": "Pipeline"|"Confirmed"|"On hold"|"Closed","project_type": "T&M"|"Fixed fee"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_role": ["admin", "finance", "manager", "viewer"],"pipeline_stage": ["Proposing", "Solutioning", "Negotiating", "Won", "Wash"],"project_status": ["Pipeline", "Confirmed", "On hold", "Closed"],"project_type": ["T&M", "Fixed fee"]
          }
        }
} as const
