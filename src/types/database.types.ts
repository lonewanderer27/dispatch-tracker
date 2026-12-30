
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "app_permissions": {
                  Row: {
                    "create": boolean,"delete": boolean,"read": boolean,"resource": string,"role_id": string,"update": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "create"?: boolean,"delete"?: boolean,"read"?: boolean,"resource": string,"role_id": string,"update"?: boolean
                  }
                  Update: {
                    "create"?: boolean,"delete"?: boolean,"read"?: boolean,"resource"?: string,"role_id"?: string,"update"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "app_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"areas": {
                  Row: {
                    "description": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "description"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cleaners": {
                  Row: {
                    "first_name": string,"id": string,"last_name": string,"middle_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "first_name": string,"id"?: string,"last_name": string,"middle_name"?: string | null
                  }
                  Update: {
                    "first_name"?: string,"id"?: string,"last_name"?: string,"middle_name"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"cleaners_hours": {
                  Row: {
                    "cleaner_id": string,"effective_period": unknown,"hours": number,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cleaner_id": string,"effective_period": unknown,"hours": number,"id"?: string
                  }
                  Update: {
                    "cleaner_id"?: string,"effective_period"?: unknown,"hours"?: number,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cleaners_hours_cleaner_id_fkey"
      columns: ["cleaner_id"]
isOneToOne: false
      referencedRelation: "cleaners"
      referencedColumns: ["id"]
    }
                  ]
                },"cleaning_feedbacks": {
                  Row: {
                    "cleaning_job_id": string,"created_at": string,"feedback": string | null,"id": string,"rating": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cleaning_job_id": string,"created_at"?: string,"feedback"?: string | null,"id"?: string,"rating": number
                  }
                  Update: {
                    "cleaning_job_id"?: string,"created_at"?: string,"feedback"?: string | null,"id"?: string,"rating"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "cleaning_feedbacks_cleaning_job_id_fkey"
      columns: ["cleaning_job_id"]
isOneToOne: false
      referencedRelation: "cleaning_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"cleaning_job_areas": {
                  Row: {
                    "area_id": string,"cleaning_job_id": string,"description": string | null,"id": string,"priority": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "area_id": string,"cleaning_job_id": string,"description"?: string | null,"id"?: string,"priority"?: boolean
                  }
                  Update: {
                    "area_id"?: string,"cleaning_job_id"?: string,"description"?: string | null,"id"?: string,"priority"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "cleaning_job_areas_area_id_fkey"
      columns: ["area_id"]
isOneToOne: false
      referencedRelation: "areas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_job_areas_cleaning_job_id_fkey"
      columns: ["cleaning_job_id"]
isOneToOne: false
      referencedRelation: "cleaning_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"cleaning_job_assignments": {
                  Row: {
                    "cleaner_id": string,"cleaning_job_id": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cleaner_id": string,"cleaning_job_id": string,"id"?: string
                  }
                  Update: {
                    "cleaner_id"?: string,"cleaning_job_id"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cleaning_job_assignments_cleaner_id_fkey"
      columns: ["cleaner_id"]
isOneToOne: false
      referencedRelation: "cleaners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_job_assignments_cleaning_job_id_fkey"
      columns: ["cleaning_job_id"]
isOneToOne: false
      referencedRelation: "cleaning_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"cleaning_job_cleaning_types": {
                  Row: {
                    "cleaning_job_id": string,"cleaning_type_id": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cleaning_job_id": string,"cleaning_type_id": string,"id"?: string
                  }
                  Update: {
                    "cleaning_job_id"?: string,"cleaning_type_id"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cleaning_job_cleaning_types_cleaning_job_id_fkey"
      columns: ["cleaning_job_id"]
isOneToOne: false
      referencedRelation: "cleaning_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_job_cleaning_types_cleaning_type_id_fkey"
      columns: ["cleaning_type_id"]
isOneToOne: false
      referencedRelation: "cleaning_types"
      referencedColumns: ["id"]
    }
                  ]
                },"cleaning_job_items": {
                  Row: {
                    "cleaning_job_id": string,"description": string | null,"id": string,"item_id": string,"priority": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "cleaning_job_id": string,"description"?: string | null,"id"?: string,"item_id": string,"priority"?: boolean
                  }
                  Update: {
                    "cleaning_job_id"?: string,"description"?: string | null,"id"?: string,"item_id"?: string,"priority"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "cleaning_job_items_cleaning_job_id_fkey"
      columns: ["cleaning_job_id"]
isOneToOne: false
      referencedRelation: "cleaning_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_job_items_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"cleaning_job_updates": {
                  Row: {
                    "changed_by": string | null,"cleaning_job_id": string,"created_at": string,"id": string,"new_status_id": string,"old_status_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_by"?: string | null,"cleaning_job_id": string,"created_at"?: string,"id"?: string,"new_status_id": string,"old_status_id"?: string | null
                  }
                  Update: {
                    "changed_by"?: string | null,"cleaning_job_id"?: string,"created_at"?: string,"id"?: string,"new_status_id"?: string,"old_status_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cleaning_job_updates_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_job_updates_cleaning_job_id_fkey"
      columns: ["cleaning_job_id"]
isOneToOne: false
      referencedRelation: "cleaning_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_job_updates_new_status_id_fkey"
      columns: ["new_status_id"]
isOneToOne: false
      referencedRelation: "cleaning_statuses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_job_updates_old_status_id_fkey"
      columns: ["old_status_id"]
isOneToOne: false
      referencedRelation: "cleaning_statuses"
      referencedColumns: ["id"]
    }
                  ]
                },"cleaning_jobs": {
                  Row: {
                    "cancellation_reason": string | null,"cleaners_needed": number,"cleaning_status_id": string,"client_id": string,"contact_id": string | null,"created_at": string,"description": string | null,"hours": number,"id": string,"pets": string | null,"property_id": string,"rescheduled_to_job_id": string | null,"schedule": string,"total_rate": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cancellation_reason"?: string | null,"cleaners_needed": number,"cleaning_status_id"?: string,"client_id": string,"contact_id"?: string | null,"created_at"?: string,"description"?: string | null,"hours": number,"id"?: string,"pets"?: string | null,"property_id": string,"rescheduled_to_job_id"?: string | null,"schedule": string,"total_rate": number
                  }
                  Update: {
                    "cancellation_reason"?: string | null,"cleaners_needed"?: number,"cleaning_status_id"?: string,"client_id"?: string,"contact_id"?: string | null,"created_at"?: string,"description"?: string | null,"hours"?: number,"id"?: string,"pets"?: string | null,"property_id"?: string,"rescheduled_to_job_id"?: string | null,"schedule"?: string,"total_rate"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "cleaning_jobs_cleaning_status_id_fkey"
      columns: ["cleaning_status_id"]
isOneToOne: false
      referencedRelation: "cleaning_statuses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_jobs_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_jobs_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_jobs_property_id_fkey"
      columns: ["property_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_jobs_rescheduled_to_job_id_fkey"
      columns: ["rescheduled_to_job_id"]
isOneToOne: false
      referencedRelation: "cleaning_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"cleaning_jobs_hour_durations": {
                  Row: {
                    "changed_by": string | null,"cleaning_job_id": string,"created_at": string,"id": string,"new_hours": number,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_by"?: string | null,"cleaning_job_id": string,"created_at"?: string,"id"?: string,"new_hours": number,"reason": string
                  }
                  Update: {
                    "changed_by"?: string | null,"cleaning_job_id"?: string,"created_at"?: string,"id"?: string,"new_hours"?: number,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cleaning_jobs_hour_durations_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cleaning_jobs_hour_durations_cleaning_job_id_fkey"
      columns: ["cleaning_job_id"]
isOneToOne: false
      referencedRelation: "cleaning_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"cleaning_statuses": {
                  Row: {
                    "color_motif": string,"id": string,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color_motif"?: string,"id"?: string,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "color_motif"?: string,"id"?: string,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"cleaning_types": {
                  Row: {
                    "color_motif": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color_motif"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "color_motif"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"clients": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"name": string,"contact_search": string | null
                  }
                  ComputedFields: "contact_search"
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clients_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"companies": {
                  Row: {
                    "color_motif": string,"contact_no": string | null,"default": boolean,"email": string | null,"id": string,"messenger_link": string | null,"name": string,"whatsapp": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "color_motif"?: string,"contact_no"?: string | null,"default"?: boolean,"email"?: string | null,"id"?: string,"messenger_link"?: string | null,"name": string,"whatsapp"?: string | null
                  }
                  Update: {
                    "color_motif"?: string,"contact_no"?: string | null,"default"?: boolean,"email"?: string | null,"id"?: string,"messenger_link"?: string | null,"name"?: string,"whatsapp"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"company_billing_details": {
                  Row: {
                    "address_line_1": string | null,"address_line_2": string | null,"city": string | null,"company_id": string,"country_code": string | null,"gst_percent": number | null,"invoice_email": string | null,"name": string | null,"postal_code": string | null,"province_state": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line_1"?: string | null,"address_line_2"?: string | null,"city"?: string | null,"company_id": string,"country_code"?: string | null,"gst_percent"?: number | null,"invoice_email"?: string | null,"name"?: string | null,"postal_code"?: string | null,"province_state"?: string | null
                  }
                  Update: {
                    "address_line_1"?: string | null,"address_line_2"?: string | null,"city"?: string | null,"company_id"?: string,"country_code"?: string | null,"gst_percent"?: number | null,"invoice_email"?: string | null,"name"?: string | null,"postal_code"?: string | null,"province_state"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_billing_details_company_id_fkey"
      columns: ["company_id"]
isOneToOne: true
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"company_cleaners": {
                  Row: {
                    "cleaner_id": string,"company_id": string,"created_at": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cleaner_id": string,"company_id": string,"created_at"?: string,"id"?: string
                  }
                  Update: {
                    "cleaner_id"?: string,"company_id"?: string,"created_at"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_cleaners_cleaner_id_fkey"
      columns: ["cleaner_id"]
isOneToOne: false
      referencedRelation: "cleaners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_cleaners_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"company_subcontractors": {
                  Row: {
                    "company_id": string,"subcontractor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"subcontractor_id": string
                  }
                  Update: {
                    "company_id"?: string,"subcontractor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_subcontractors_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_subcontractors_subcontractor_id_fkey"
      columns: ["subcontractor_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"contacts": {
                  Row: {
                    "client_id": string,"contact_no": string | null,"first_name": string,"id": string,"last_name": string | null,"messenger_link": string | null,"whatsapp": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"contact_no"?: string | null,"first_name": string,"id"?: string,"last_name"?: string | null,"messenger_link"?: string | null,"whatsapp"?: string | null
                  }
                  Update: {
                    "client_id"?: string,"contact_no"?: string | null,"first_name"?: string,"id"?: string,"last_name"?: string | null,"messenger_link"?: string | null,"whatsapp"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contacts_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"invoice_cleaning_jobs": {
                  Row: {
                    "cleaning_job_id": string,"invoice_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cleaning_job_id": string,"invoice_id": string
                  }
                  Update: {
                    "cleaning_job_id"?: string,"invoice_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_cleaning_jobs_cleaning_job_id_fkey"
      columns: ["cleaning_job_id"]
isOneToOne: false
      referencedRelation: "cleaning_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_cleaning_jobs_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    }
                  ]
                },"invoice_lines": {
                  Row: {
                    "customer_name": string | null,"description": string | null,"hours": number | null,"id": string,"invoice_id": string,"position": number,"quantity": number | null,"service_address": string | null,"service_date": string | null,"unit_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "customer_name"?: string | null,"description"?: string | null,"hours"?: number | null,"id"?: string,"invoice_id": string,"position": number,"quantity"?: number | null,"service_address"?: string | null,"service_date"?: string | null,"unit_price": number
                  }
                  Update: {
                    "customer_name"?: string | null,"description"?: string | null,"hours"?: number | null,"id"?: string,"invoice_id"?: string,"position"?: number,"quantity"?: number | null,"service_address"?: string | null,"service_date"?: string | null,"unit_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_lines_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    }
                  ]
                },"invoice_statuses": {
                  Row: {
                    "id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string
                  }
                  Update: {
                    "id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"invoice_templates": {
                  Row: {
                    "company_billed_to_id": string | null,"company_id": string,"default_show_hours": boolean,"default_show_qty": boolean,"draft": boolean,"id": string,"locked": boolean,"template": string,"variant": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "company_billed_to_id"?: string | null,"company_id": string,"default_show_hours"?: boolean,"default_show_qty"?: boolean,"draft"?: boolean,"id"?: string,"locked"?: boolean,"template": string,"variant"?: string,"version"?: number
                  }
                  Update: {
                    "company_billed_to_id"?: string | null,"company_id"?: string,"default_show_hours"?: boolean,"default_show_qty"?: boolean,"draft"?: boolean,"id"?: string,"locked"?: boolean,"template"?: string,"variant"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_templates_company_billed_to_id_fkey"
      columns: ["company_billed_to_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_templates_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "bill_to_company_id": string | null,"client_id": string | null,"description": string | null,"due_date": string | null,"gst_amount": number,"gst_percent": number,"id": string,"invoice_date": string,"invoice_number": string,"invoice_status_id": string,"invoice_template_id": string,"issued_by_company_id": string,"notes": string | null,"paid_amount": number,"paid_on": string | null,"show_hours": boolean,"show_qty": boolean,"subtotal": number,"terms_and_conditions": string | null,"tip": number,"total": number,"total_hours": number,"updated_at": string,"void_reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bill_to_company_id"?: string | null,"client_id"?: string | null,"description"?: string | null,"due_date"?: string | null,"gst_amount"?: number,"gst_percent"?: number,"id"?: string,"invoice_date"?: string,"invoice_number": string,"invoice_status_id"?: string,"invoice_template_id": string,"issued_by_company_id": string,"notes"?: string | null,"paid_amount"?: number,"paid_on"?: string | null,"show_hours"?: boolean,"show_qty"?: boolean,"subtotal"?: number,"terms_and_conditions"?: string | null,"tip"?: number,"total"?: number,"total_hours"?: number,"updated_at"?: string,"void_reason"?: string | null
                  }
                  Update: {
                    "bill_to_company_id"?: string | null,"client_id"?: string | null,"description"?: string | null,"due_date"?: string | null,"gst_amount"?: number,"gst_percent"?: number,"id"?: string,"invoice_date"?: string,"invoice_number"?: string,"invoice_status_id"?: string,"invoice_template_id"?: string,"issued_by_company_id"?: string,"notes"?: string | null,"paid_amount"?: number,"paid_on"?: string | null,"show_hours"?: boolean,"show_qty"?: boolean,"subtotal"?: number,"terms_and_conditions"?: string | null,"tip"?: number,"total"?: number,"total_hours"?: number,"updated_at"?: string,"void_reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_bill_to_company_id_fkey"
      columns: ["bill_to_company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_invoice_status_id_fkey"
      columns: ["invoice_status_id"]
isOneToOne: false
      referencedRelation: "invoice_statuses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_invoice_template_id_fkey"
      columns: ["invoice_template_id"]
isOneToOne: false
      referencedRelation: "invoice_templates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_issued_by_company_id_fkey"
      columns: ["issued_by_company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"invoices_updates": {
                  Row: {
                    "changed_by": string | null,"created_at": string,"id": string,"invoice_id": string,"new_status_id": string,"old_status_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_by"?: string | null,"created_at"?: string,"id"?: string,"invoice_id": string,"new_status_id": string,"old_status_id"?: string | null
                  }
                  Update: {
                    "changed_by"?: string | null,"created_at"?: string,"id"?: string,"invoice_id"?: string,"new_status_id"?: string,"old_status_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_updates_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_updates_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_updates_new_status_id_fkey"
      columns: ["new_status_id"]
isOneToOne: false
      referencedRelation: "invoice_statuses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_updates_old_status_id_fkey"
      columns: ["old_status_id"]
isOneToOne: false
      referencedRelation: "invoice_statuses"
      referencedColumns: ["id"]
    }
                  ]
                },"items": {
                  Row: {
                    "description": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "description"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"created_at": string,"id": string,"invoice_id": string,"note": string | null,"paid_on": string,"payment_method": string | null,"payment_reference": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: string,"invoice_id": string,"note"?: string | null,"paid_on"?: string,"payment_method"?: string | null,"payment_reference"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: string,"invoice_id"?: string,"note"?: string | null,"paid_on"?: string,"payment_method"?: string | null,"payment_reference"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    }
                  ]
                },"preferred_cleaners": {
                  Row: {
                    "cleaner_id": string,"client_id": string,"created_at": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cleaner_id": string,"client_id": string,"created_at"?: string,"id"?: string
                  }
                  Update: {
                    "cleaner_id"?: string,"client_id"?: string,"created_at"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "preferred_cleaners_cleaner_id_fkey"
      columns: ["cleaner_id"]
isOneToOne: false
      referencedRelation: "cleaners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "preferred_cleaners_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "company_id": string | null,"created_at": string,"display_name": string,"id": string,"preferred_theme": string,"preferred_time_zone": string,"role_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id"?: string | null,"created_at"?: string,"display_name"?: string,"id": string,"preferred_theme"?: string,"preferred_time_zone"?: string,"role_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"preferred_theme"?: string,"preferred_time_zone"?: string,"role_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"properties": {
                  Row: {
                    "address_line_1": string,"address_line_2": string | null,"city": string,"client_id": string,"country_code": string,"id": string,"parking_instructions": string | null,"postal_code": string,"property_type_id": string,"province_state": string,"sqft": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line_1": string,"address_line_2"?: string | null,"city": string,"client_id": string,"country_code": string,"id"?: string,"parking_instructions"?: string | null,"postal_code": string,"property_type_id": string,"province_state": string,"sqft"?: number | null
                  }
                  Update: {
                    "address_line_1"?: string,"address_line_2"?: string | null,"city"?: string,"client_id"?: string,"country_code"?: string,"id"?: string,"parking_instructions"?: string | null,"postal_code"?: string,"property_type_id"?: string,"province_state"?: string,"sqft"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "properties_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "properties_property_type_id_fkey"
      columns: ["property_type_id"]
isOneToOne: false
      referencedRelation: "property_types"
      referencedColumns: ["id"]
    }
                  ]
                },"property_types": {
                  Row: {
                    "id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string
                  }
                  Update: {
                    "id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recurring_cleaning_jobs": {
                  Row: {
                    "cleaning_job_id": string,"created_at": string,"effective_period": unknown,"id": string,"next_cleaning_job_id": string | null,"recurring_type_id": string,"series_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cleaning_job_id": string,"created_at"?: string,"effective_period"?: unknown,"id"?: string,"next_cleaning_job_id"?: string | null,"recurring_type_id": string,"series_id"?: string
                  }
                  Update: {
                    "cleaning_job_id"?: string,"created_at"?: string,"effective_period"?: unknown,"id"?: string,"next_cleaning_job_id"?: string | null,"recurring_type_id"?: string,"series_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recurring_cleaning_jobs_cleaning_job_id_fkey"
      columns: ["cleaning_job_id"]
isOneToOne: true
      referencedRelation: "cleaning_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recurring_cleaning_jobs_next_cleaning_job_id_fkey"
      columns: ["next_cleaning_job_id"]
isOneToOne: false
      referencedRelation: "cleaning_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recurring_cleaning_jobs_recurring_type_id_fkey"
      columns: ["recurring_type_id"]
isOneToOne: false
      referencedRelation: "recurring_types"
      referencedColumns: ["id"]
    }
                  ]
                },"recurring_types": {
                  Row: {
                    "code": string,"color_motif": string,"id": string,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"color_motif"?: string,"id"?: string,"name": string,"sort_order": number
                  }
                  Update: {
                    "code"?: string,"color_motif"?: string,"id"?: string,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"roles": {
                  Row: {
                    "id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string
                  }
                  Update: {
                    "id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_update_profile":
{ Args: { "p_company_id"?: string,"p_display_name": string,"p_role_id": string,"p_user_id": string }; Returns: undefined
                           },
"assign_subcontractor_company":
{ Args: { "p_child_company_ids": (string)[],"p_parent_company_id": string }; Returns: undefined
                           },
"assign_works_for_companies":
{ Args: { "p_company_id": string,"p_parent_company_ids": (string)[] }; Returns: undefined
                           },
"color_motifs":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"contact_search":
{ Args: { "c": Omit<Database["public"]['Tables']["clients"]['Row'], Database["public"]['Tables']["clients"]['ComputedFields']> }; Returns: string
                           },
"create_and_assign_cleaners":
{ Args: { "p_company_ids"?: (string)[],"p_company_started_at"?: Json,"p_effective_from"?: string,"p_effective_to"?: string,"p_first_name": string,"p_hours"?: number,"p_last_name": string,"p_middle_name"?: string }; Returns: string
                           },
"create_cleaning_job":
{ Args: { "p_payload": Json }; Returns: string
                           },
"create_client_property":
{ Args: { "p_address_line_1": string,"p_address_line_2"?: string,"p_city": string,"p_client_id": string,"p_country_code": string,"p_parking_instructions"?: string,"p_postal_code": string,"p_property_type_id": string,"p_province_state": string,"p_sqft"?: number }; Returns: string
                           },
"dashboard_validate_range":
{ Args: { "p_date_from": string,"p_date_to": string,"p_time_zone"?: string }; Returns: string
                           },
"dashboard_validate_tz":
{ Args: { "p_time_zone"?: string }; Returns: string
                           },
"delete_client":
{ Args: { "p_client_id": string }; Returns: undefined
                           },
"delete_client_property":
{ Args: { "p_property_id": string }; Returns: undefined
                           },
"delete_invoice_payment":
{ Args: { "p_payment_id": string }; Returns: undefined
                           },
"extend_cleaning_job_hours":
{ Args: { "p_expected_hours"?: number,"p_extend_by": number,"p_job_id": string,"p_reason": string }; Returns: string
                           },
"get_cleaners_for_cleaning_job_id":
{ Args: { "p_cleaning_job_id": string }; Returns: {
              "cleaner_id": string,"full_name": string
            }[]
                           },
"get_cleaners_hours":
{ Args: { "p_cleaning_status_ids"?: (string)[],"p_date_from": string,"p_date_to": string,"p_time_zone"?: string }; Returns: {
              "cleaner_id": string,"hours_by_status": Json,"utilization": number
            }[]
                           },
"get_cleaning_jobs":
{ Args: { "p_cleaner_ids"?: (string)[],"p_cleaning_status_ids"?: (string)[],"p_cleaning_type_ids"?: (string)[],"p_client_ids"?: (string)[],"p_company_ids"?: (string)[],"p_date_from"?: string,"p_date_range"?: string,"p_date_to"?: string,"p_feedback_search"?: string,"p_page"?: number,"p_page_size"?: number,"p_payment_statuses"?: (string)[],"p_ratings"?: (number)[],"p_recurring_type_ids"?: (string)[],"p_search"?: string,"p_sort_by"?: string,"p_sort_dir"?: string,"p_time_zone"?: string,"p_uninvoiced_only"?: boolean }; Returns: {
              "address": string,"avg_rating": number,"cancellation_reason": string,"cleaners": Json,"cleaning_types": Json,"client_id": string,"client_name": string,"company_color": string,"company_id": string,"company_name": string,"contact_no": string,"description": string,"effective_hours": number,"extension_count": number,"feedbacks": Json,"hours": number,"id": string,"messenger_link": string,"payment_invoice_id": string,"payment_invoice_number": string,"payment_invoice_total": number,"payment_paid_amount": number,"payment_percent": number,"payment_status": string,"pets": string,"recurring_type_color": string,"recurring_type_id": string,"recurring_type_name": string,"rescheduled_to_job_id": string,"schedule": string,"status_color": string,"status_id": string,"status_name": string,"total_count": number,"total_rate": number,"whatsapp": string
            }[]
                           },
"get_client_feedbacks_for_cleaning_job_id":
{ Args: { "p_cleaning_job_id": string }; Returns: {
              "created_at": string,"feedback": string,"id": string,"rating": number
            }[]
                           },
"get_client_properties":
{ Args: { "p_client_ids": (string)[] }; Returns: {
              "address_line_1": string,"address_line_2": string,"city": string,"client_id": string,"country_code": string,"id": string,"parking_instructions": string,"postal_code": string,"property_type_id": string,"province_state": string,"sqft": number,"summary_address": string
            }[]
                           },
"get_clients":
{ Args: { "p_company_ids"?: (string)[],"p_page"?: number,"p_page_size"?: number,"p_search"?: string,"p_sort_by"?: string,"p_sort_dir"?: string }; Returns: {
              "company_color": string,"company_id": string,"company_name": string,"contacts": Json,"created_at": string,"id": string,"name": string,"preferred_cleaners": Json,"total_count": number
            }[]
                           },
"get_complete_address_for_property_id":
{ Args: { "p_property_id": string }; Returns: string
                           },
"get_dashboard_booked_hours_vs_capacity":
{ Args: { "p_time_zone"?: string }; Returns: {
              "booked_hours": number,"capacity_hours": number,"day": string
            }[]
                           },
"get_dashboard_cancellations_by_month":
{ Args: { "p_date_from": string,"p_date_to": string,"p_time_zone"?: string }; Returns: {
              "cancellation_rate": number,"month_start": string,"not_rescheduled_count": number,"rescheduled_count": number
            }[]
                           },
"get_dashboard_cleaner_utilization":
{ Args: { "p_date_from": string,"p_date_to": string,"p_time_zone"?: string }; Returns: {
              "booked_hours": number,"capacity_hours": number,"cleaner_id": string,"cleaner_name": string,"utilization_percent": number
            }[]
                           },
"get_dashboard_days_to_pay_and_invoice":
{ Args: { "p_date_from": string,"p_date_to": string,"p_time_zone"?: string }; Returns: {
              "avg_days_to_invoice": number,"avg_days_to_pay": number,"month_start": string
            }[]
                           },
"get_dashboard_invoiced_vs_collected":
{ Args: { "p_date_from": string,"p_date_to": string }; Returns: {
              "collected_amount": number,"invoiced_amount": number,"month_start": string
            }[]
                           },
"get_dashboard_jobs_by_cleaning_type":
{ Args: { "p_date_from": string,"p_date_to": string,"p_time_zone"?: string }; Returns: {
              "cleaning_type_id": string,"color_motif": string,"job_count": number,"type_name": string
            }[]
                           },
"get_dashboard_jobs_week_by_status":
{ Args: { "p_time_zone"?: string }; Returns: {
              "color_motif": string,"day": string,"job_count": number,"sort_order": number,"status_id": string,"status_name": string
            }[]
                           },
"get_dashboard_kpis":
{ Args: { "p_date_from": string,"p_date_to": string,"p_time_zone"?: string }; Returns: {
              "cash_collected": number,"invoiced_revenue": number,"new_clients": number,"outstanding_receivables": number,"overdue_receivables": number,"prev_cash_collected": number,"prev_from": string,"prev_invoiced_revenue": number,"prev_new_clients": number,"prev_to": string,"unbilled_job_count": number,"unbilled_revenue": number
            }[]
                           },
"get_dashboard_lost_vs_saved_revenue":
{ Args: { "p_date_from": string,"p_date_to": string,"p_time_zone"?: string }; Returns: {
              "lost_revenue": number,"month_start": string,"saved_revenue": number
            }[]
                           },
"get_dashboard_payment_method_mix":
{ Args: { "p_date_from": string,"p_date_to": string }; Returns: {
              "amount": number,"payment_count": number,"payment_method": string
            }[]
                           },
"get_dashboard_receivables_aging":
{ Args: { "p_time_zone"?: string }; Returns: {
              "amount": number,"bucket": string,"invoice_count": number,"sort_order": number
            }[]
                           },
"get_dashboard_recurring_vs_one_off":
{ Args: { "p_date_from": string,"p_date_to": string,"p_time_zone"?: string }; Returns: {
              "category": string,"color_motif": string,"job_count": number,"sort_order": number
            }[]
                           },
"get_dashboard_revenue_by_company":
{ Args: { "p_date_from": string,"p_date_to": string }; Returns: {
              "color_motif": string,"company_id": string,"company_name": string,"revenue": number
            }[]
                           },
"get_dashboard_worklists":
{ Args: { "p_limit"?: number,"p_time_zone"?: string }; Returns: {
              "cancelled_not_rescheduled_count": number,"cancelled_not_rescheduled_items": Json,"done_not_invoiced_count": number,"done_not_invoiced_items": Json,"done_not_invoiced_total": number,"past_not_done_count": number,"past_not_done_items": Json,"understaffed_count": number,"understaffed_items": Json
            }[]
                           },
"get_invoice_payments":
{ Args: { "p_invoice_id": string }; Returns: {
              "amount": number,"created_at": string,"id": string,"invoice_id": string,"note": string,"paid_on": string,"payment_method": string,"payment_reference": string
            }[]
                           },
"get_invoices":
{ Args: { "p_bill_to_ids"?: (string)[],"p_include_void"?: boolean,"p_issuer_ids"?: (string)[],"p_page"?: number,"p_page_size"?: number,"p_search"?: string,"p_sort_by"?: string,"p_sort_dir"?: string,"p_status_ids"?: (string)[] }; Returns: {
              "bill_to_color": string,"bill_to_kind": string,"bill_to_name": string,"due_date": string,"id": string,"invoice_date": string,"invoice_number": string,"issued_by_color": string,"issued_by_name": string,"linked_jobs": Json,"paid_amount": number,"paid_on": string,"status_id": string,"status_name": string,"total": number,"total_count": number,"updated_at": string
            }[]
                           },
"get_invoices_for_cleaning_jobs":
{ Args: { "p_cleaning_job_ids": (string)[],"p_include_void"?: boolean }; Returns: {
              "bill_to_kind": string,"bill_to_name": string,"cleaning_job_ids": (string)[],"due_date": string,"id": string,"invoice_date": string,"invoice_number": string,"issued_by_name": string,"paid_amount": number,"status_id": string,"status_name": string,"total": number,"total_job_count": number
            }[]
                           },
"get_my_permissions":
{ Args: Record<PropertyKey, never>; Returns: {
              "create": boolean,"delete": boolean,"read": boolean,"resource": string,"update": boolean
            }[]
                           },
"has_permission":
{ Args: { "p_action": string,"p_resource": string }; Returns: boolean
                           },
"invoice_number_prefix":
{ Args: { "p_company_id": string }; Returns: string
                           },
"is_valid_time_zone":
{ Args: { "tz": string }; Returns: boolean
                           },
"issue_invoice":
{ Args: { "p_invoice_id": string }; Returns: undefined
                           },
"link_cleaner_companies":
{ Args: { "p_cleaner_id": string,"p_company_ids": (string)[],"p_company_started_at"?: Json,"p_effective_from"?: string,"p_effective_to"?: string,"p_hours"?: number }; Returns: undefined
                           },
"mark_invoice_paid":
{ Args: { "p_expected_status_id": string,"p_invoice_id": string,"p_note"?: string,"p_paid_on": string,"p_payment_method"?: string,"p_payment_reference"?: string }; Returns: undefined
                           },
"parse_iso_date_param":
{ Args: { "p_label"?: string,"p_value": string }; Returns: string
                           },
"parse_timestamptz_param":
{ Args: { "p_label"?: string,"p_value": string }; Returns: string
                           },
"price_invoice_lines":
{ Args: { "p_company_id": string,"p_lines": Json,"p_show_hours"?: boolean,"p_show_qty"?: boolean,"p_tip"?: number }; Returns: Json
                           },
"record_invoice_payment":
{ Args: { "p_amount": number,"p_expected_status_id": string,"p_invoice_id": string,"p_note"?: string,"p_paid_on": string,"p_payment_method"?: string,"p_payment_reference"?: string }; Returns: string
                           },
"reschedule_cancelled_cleaning_job":
{ Args: { "p_schedule": string,"p_source_job_id": string,"p_time_zone"?: string }; Returns: string
                           },
"save_client":
{ Args: { "p_client_id"?: string,"p_company_id": string,"p_name": string,"p_preferred_cleaner_ids"?: (string)[] }; Returns: string
                           },
"save_company":
{ Args: { "p_address_line_1"?: string,"p_address_line_2"?: string,"p_billing_name"?: string,"p_city"?: string,"p_color_motif"?: string,"p_company_id"?: string,"p_contact_no"?: string,"p_country_code"?: string,"p_email"?: string,"p_gst_percent"?: number,"p_invoice_email"?: string,"p_messenger_link"?: string,"p_name"?: string,"p_postal_code"?: string,"p_province_state"?: string,"p_subcontractor_ids"?: (string)[],"p_whatsapp"?: string,"p_works_for_company_ids"?: (string)[] }; Returns: string
                           },
"save_company_billing_details":
{ Args: { "p_address_line_1"?: string,"p_address_line_2"?: string,"p_city"?: string,"p_company_id": string,"p_country_code"?: string,"p_gst_percent"?: number,"p_invoice_email"?: string,"p_name"?: string,"p_postal_code"?: string,"p_province_state"?: string }; Returns: undefined
                           },
"save_invoice":
{ Args: { "p_bill_to_company_id": string,"p_cleaning_job_ids"?: (string)[],"p_client_id": string,"p_due_date": string,"p_expected_updated_at": string,"p_invoice_date": string,"p_invoice_id": string,"p_invoice_template_id": string,"p_issued_by_company_id": string,"p_lines": Json,"p_notes": string,"p_replace_draft_invoice_ids"?: (string)[],"p_show_hours"?: boolean,"p_show_qty"?: boolean,"p_terms_and_conditions"?: string,"p_tip"?: number }; Returns: string
                           },
"schedule_next_cleaning_job":
{ Args: { "p_schedule": string,"p_source_job_id": string,"p_time_zone"?: string }; Returns: string
                           },
"set_cleaner_hours":
{ Args: { "p_cleaner_id": string,"p_effective_from": string,"p_effective_to"?: string,"p_hours": number }; Returns: string
                           },
"set_cleaning_job_cleaners":
{ Args: { "p_cleaner_ids": (string)[],"p_expected_cleaner_ids": (string)[],"p_job_id": string }; Returns: undefined
                           },
"set_cleaning_job_cleaning_types":
{ Args: { "p_expected_type_ids": (string)[],"p_job_id": string,"p_type_ids": (string)[] }; Returns: undefined
                           },
"set_cleaning_job_recurring_settings":
{ Args: { "p_effective_from"?: string,"p_effective_to"?: string,"p_job_id": string,"p_recurring_type_id"?: string }; Returns: undefined
                           },
"set_cleaning_job_status":
{ Args: { "p_cancellation_reason"?: string,"p_expected_status_id": string,"p_job_id": string,"p_new_status_id": string }; Returns: undefined
                           },
"set_client_preferred_cleaner":
{ Args: { "p_cleaner_id": string,"p_client_id": string,"p_preferred"?: boolean }; Returns: undefined
                           },
"set_default_company":
{ Args: { "p_company_id": string }; Returns: undefined
                           },
"unmark_invoice_paid":
{ Args: { "p_expected_status_id": string,"p_invoice_id": string }; Returns: undefined
                           },
"update_cleaner_and_companies":
{ Args: { "p_cleaner_id": string,"p_company_ids"?: (string)[],"p_company_started_at"?: Json,"p_effective_from"?: string,"p_effective_to"?: string,"p_first_name": string,"p_hours"?: number,"p_last_name": string,"p_middle_name"?: string }; Returns: undefined
                           },
"update_cleaning_job":
{ Args: { "p_job_id": string,"p_payload": Json }; Returns: string
                           },
"update_client_property":
{ Args: { "p_address_line_1": string,"p_address_line_2"?: string,"p_city": string,"p_country_code": string,"p_parking_instructions"?: string,"p_postal_code": string,"p_property_id": string,"p_property_type_id": string,"p_province_state": string,"p_sqft"?: number }; Returns: string
                           },
"validate_property_input":
{ Args: { "p_address_line_1": string,"p_city": string,"p_country_code": string,"p_postal_code": string,"p_property_type_id": string,"p_province_state": string,"p_sqft"?: number }; Returns: undefined
                           },
"void_invoice":
{ Args: { "p_expected_status_id": string,"p_invoice_id": string,"p_reason"?: string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
