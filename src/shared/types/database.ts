
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "assets": {
                  Row: {
                    "byte_size": number,"content_hash": string | null,"created_at": string,"id": string,"media_type": string,"original_filename": string | null,"status": string,"storage_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "byte_size": number,"content_hash"?: string | null,"created_at"?: string,"id"?: string,"media_type": string,"original_filename"?: string | null,"status"?: string,"storage_key": string
                  }
                  Update: {
                    "byte_size"?: number,"content_hash"?: string | null,"created_at"?: string,"id"?: string,"media_type"?: string,"original_filename"?: string | null,"status"?: string,"storage_key"?: string
                  }
                  Relationships: [
                    
                  ]
                },"authors": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"bound_explanations": {
                  Row: {
                    "artifact_key": string | null,"chain": Json | null,"component_result_id": string,"endpoint": string,"event_id": string,"id": string,"side": string
                  }
                  ComputedFields: never
                  Insert: {
                    "artifact_key"?: string | null,"chain"?: Json | null,"component_result_id": string,"endpoint": string,"event_id": string,"id"?: string,"side": string
                  }
                  Update: {
                    "artifact_key"?: string | null,"chain"?: Json | null,"component_result_id"?: string,"endpoint"?: string,"event_id"?: string,"id"?: string,"side"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bound_explanations_component_result_id_event_id_fkey"
      columns: ["component_result_id","event_id"]
isOneToOne: false
      referencedRelation: "resolved_events"
      referencedColumns: ["component_result_id","event_id"]
    }
                  ]
                },"component_results": {
                  Row: {
                    "compiler_version": string,"created_at": string,"edge_count": number,"graph_artifact_key": string,"id": string,"input_hash": string,"normalizer_version": string,"point_count": number,"solver_version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "compiler_version": string,"created_at"?: string,"edge_count": number,"graph_artifact_key": string,"id"?: string,"input_hash": string,"normalizer_version": string,"point_count": number,"solver_version": string
                  }
                  Update: {
                    "compiler_version"?: string,"created_at"?: string,"edge_count"?: number,"graph_artifact_key"?: string,"id"?: string,"input_hash"?: string,"normalizer_version"?: string,"point_count"?: number,"solver_version"?: string
                  }
                  Relationships: [
                    
                  ]
                },"entities": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"current_revision": number | null,"entity_type": string,"id": string,"lifespan_event_id": string,"readiness": string,"redirect_to_entity_id": string | null,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"entity_type": string,"id"?: string,"lifespan_event_id": string,"readiness"?: string,"redirect_to_entity_id"?: string | null,"slug": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"entity_type"?: string,"id"?: string,"lifespan_event_id"?: string,"readiness"?: string,"redirect_to_entity_id"?: string | null,"slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "entities_lifespan_event_fkey"
      columns: ["lifespan_event_id","id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","owner_entity_id"]
    },{
      foreignKeyName: "entities_redirect_to_entity_id_fkey"
      columns: ["redirect_to_entity_id"]
isOneToOne: false
      referencedRelation: "entities"
      referencedColumns: ["id"]
    }
                  ]
                },"entity_versions": {
                  Row: {
                    "about": Json | null,"about_refs": Json | null,"about_schema_version": number | null,"aliases": (string)[],"avatar_key": string | null,"created_at": string,"display_name": string,"entity_id": string,"honorific_key": string | null,"imagery_policy": string,"is_ongoing": boolean,"name_search": string,"names": NonNullable<Json>,"revision": number,"summary": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: Json | null,"about_refs"?: Json | null,"about_schema_version"?: number | null,"aliases"?: (string)[],"avatar_key"?: string | null,"created_at"?: string,"display_name": string,"entity_id": string,"honorific_key"?: string | null,"imagery_policy"?: string,"is_ongoing"?: boolean,"name_search"?: string,"names"?: NonNullable<Json>,"revision": number,"summary"?: string | null
                  }
                  Update: {
                    "about"?: Json | null,"about_refs"?: Json | null,"about_schema_version"?: number | null,"aliases"?: (string)[],"avatar_key"?: string | null,"created_at"?: string,"display_name"?: string,"entity_id"?: string,"honorific_key"?: string | null,"imagery_policy"?: string,"is_ongoing"?: boolean,"name_search"?: string,"names"?: NonNullable<Json>,"revision"?: number,"summary"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "entity_versions_entity_id_fkey"
      columns: ["entity_id"]
isOneToOne: false
      referencedRelation: "entities"
      referencedColumns: ["id"]
    }
                  ]
                },"event_assets": {
                  Row: {
                    "asset_id": string,"caption": string | null,"classification": string | null,"event_id": string,"ordering": number,"revision": number
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"caption"?: string | null,"classification"?: string | null,"event_id": string,"ordering"?: number,"revision": number
                  }
                  Update: {
                    "asset_id"?: string,"caption"?: string | null,"classification"?: string | null,"event_id"?: string,"ordering"?: number,"revision"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_assets_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_assets_event_id_revision_fkey"
      columns: ["event_id","revision"]
isOneToOne: false
      referencedRelation: "event_versions"
      referencedColumns: ["event_id","revision"]
    }
                  ]
                },"event_versions": {
                  Row: {
                    "body": Json | null,"body_refs": Json | null,"body_schema_version": number | null,"created_at": string,"display_class": string,"event_id": string,"kind": string,"look": string,"place_id": string | null,"revision": number,"summary": string | null,"title": string,"title_ar": string | null,"title_search": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: Json | null,"body_refs"?: Json | null,"body_schema_version"?: number | null,"created_at"?: string,"display_class": string,"event_id": string,"kind": string,"look"?: string,"place_id"?: string | null,"revision": number,"summary"?: string | null,"title": string,"title_ar"?: string | null,"title_search"?: string
                  }
                  Update: {
                    "body"?: Json | null,"body_refs"?: Json | null,"body_schema_version"?: number | null,"created_at"?: string,"display_class"?: string,"event_id"?: string,"kind"?: string,"look"?: string,"place_id"?: string | null,"revision"?: number,"summary"?: string | null,"title"?: string,"title_ar"?: string | null,"title_search"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_versions_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_versions_place_id_fkey"
      columns: ["place_id"]
isOneToOne: false
      referencedRelation: "places"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"current_revision": number | null,"id": string,"owner_entity_id": string | null,"readiness": string,"redirect_to_event_id": string | null,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string,"owner_entity_id"?: string | null,"readiness"?: string,"redirect_to_event_id"?: string | null,"slug": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string,"owner_entity_id"?: string | null,"readiness"?: string,"redirect_to_event_id"?: string | null,"slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_owner_entity_id_fkey"
      columns: ["owner_entity_id"]
isOneToOne: true
      referencedRelation: "entities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_redirect_to_event_id_fkey"
      columns: ["redirect_to_event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"featured_comparison_versions": {
                  Row: {
                    "created_at": string,"display_calendars": (string)[],"entity_ids": (string)[],"featured_comparison_id": string,"mode": string,"revision": number,"summary": string | null,"title": string,"view_window": unknown
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_calendars"?: (string)[],"entity_ids": (string)[],"featured_comparison_id": string,"mode"?: string,"revision": number,"summary"?: string | null,"title": string,"view_window"?: unknown
                  }
                  Update: {
                    "created_at"?: string,"display_calendars"?: (string)[],"entity_ids"?: (string)[],"featured_comparison_id"?: string,"mode"?: string,"revision"?: number,"summary"?: string | null,"title"?: string,"view_window"?: unknown
                  }
                  Relationships: [
                    {
      foreignKeyName: "featured_comparison_versions_featured_comparison_id_fkey"
      columns: ["featured_comparison_id"]
isOneToOne: false
      referencedRelation: "featured_comparisons"
      referencedColumns: ["id"]
    }
                  ]
                },"featured_comparisons": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"current_revision": number | null,"id": string,"readiness": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string,"readiness"?: string,"slug": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string,"readiness"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"hadith_collections": {
                  Row: {
                    "created_at": string,"key": string,"name_ar": string | null,"name_en": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"key": string,"name_ar"?: string | null,"name_en": string
                  }
                  Update: {
                    "created_at"?: string,"key"?: string,"name_ar"?: string | null,"name_en"?: string
                  }
                  Relationships: [
                    
                  ]
                },"operations": {
                  Row: {
                    "failure_reason": string | null,"finished_at": string | null,"id": string,"kind": string,"notes": string | null,"parent_release_id": string | null,"release_id": string | null,"report": NonNullable<Json>,"started_at": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "failure_reason"?: string | null,"finished_at"?: string | null,"id"?: string,"kind": string,"notes"?: string | null,"parent_release_id"?: string | null,"release_id"?: string | null,"report"?: NonNullable<Json>,"started_at"?: string,"status"?: string
                  }
                  Update: {
                    "failure_reason"?: string | null,"finished_at"?: string | null,"id"?: string,"kind"?: string,"notes"?: string | null,"parent_release_id"?: string | null,"release_id"?: string | null,"report"?: NonNullable<Json>,"started_at"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "operations_parent_release_id_fkey"
      columns: ["parent_release_id"]
isOneToOne: false
      referencedRelation: "releases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "operations_release_id_fkey"
      columns: ["release_id"]
isOneToOne: false
      referencedRelation: "releases"
      referencedColumns: ["id"]
    }
                  ]
                },"participation_versions": {
                  Row: {
                    "created_at": string,"editorial_order": number,"entity_id": string,"event_id": string,"headline": string | null,"implied_rules_enabled": boolean,"narrative": Json | null,"narrative_refs": Json | null,"narrative_schema_version": number | null,"narrative_text": string | null,"participation_id": string,"revision": number,"role_key": string,"role_label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"editorial_order"?: number,"entity_id": string,"event_id": string,"headline"?: string | null,"implied_rules_enabled"?: boolean,"narrative"?: Json | null,"narrative_refs"?: Json | null,"narrative_schema_version"?: number | null,"narrative_text"?: string | null,"participation_id": string,"revision": number,"role_key": string,"role_label"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"editorial_order"?: number,"entity_id"?: string,"event_id"?: string,"headline"?: string | null,"implied_rules_enabled"?: boolean,"narrative"?: Json | null,"narrative_refs"?: Json | null,"narrative_schema_version"?: number | null,"narrative_text"?: string | null,"participation_id"?: string,"revision"?: number,"role_key"?: string,"role_label"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "participation_versions_participation_id_entity_id_event_id_fkey"
      columns: ["participation_id","entity_id","event_id","role_key"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id","entity_id","event_id","role_key"]
    }
                  ]
                },"participations": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"current_revision": number | null,"entity_id": string,"event_id": string,"id": string,"role_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"entity_id": string,"event_id": string,"id"?: string,"role_key": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"entity_id"?: string,"event_id"?: string,"id"?: string,"role_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "participations_entity_id_fkey"
      columns: ["entity_id"]
isOneToOne: false
      referencedRelation: "entities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "participations_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "participations_role_key_fkey"
      columns: ["role_key"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["key"]
    }
                  ]
                },"passage_links": {
                  Row: {
                    "created_at": string,"event_id": string,"note": string | null,"passage_id": string,"passage_revision": number,"relation": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"note"?: string | null,"passage_id": string,"passage_revision": number,"relation": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"note"?: string | null,"passage_id"?: string,"passage_revision"?: number,"relation"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "passage_links_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "passage_links_passage_id_passage_revision_fkey"
      columns: ["passage_id","passage_revision"]
isOneToOne: false
      referencedRelation: "passage_versions"
      referencedColumns: ["passage_id","revision"]
    }
                  ]
                },"passage_versions": {
                  Row: {
                    "arabic": string,"collection_key": string | null,"created_at": string,"era_key": string | null,"first_ayah": number | null,"hadith_number": number | null,"kind": string,"last_ayah": number | null,"note": Json | null,"note_refs": Json | null,"note_schema_version": number | null,"passage_id": string,"revision": number,"source_id": string | null,"surah": number | null,"translation": string,"transliteration": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "arabic": string,"collection_key"?: string | null,"created_at"?: string,"era_key"?: string | null,"first_ayah"?: number | null,"hadith_number"?: number | null,"kind": string,"last_ayah"?: number | null,"note"?: Json | null,"note_refs"?: Json | null,"note_schema_version"?: number | null,"passage_id": string,"revision": number,"source_id"?: string | null,"surah"?: number | null,"translation": string,"transliteration"?: string | null
                  }
                  Update: {
                    "arabic"?: string,"collection_key"?: string | null,"created_at"?: string,"era_key"?: string | null,"first_ayah"?: number | null,"hadith_number"?: number | null,"kind"?: string,"last_ayah"?: number | null,"note"?: Json | null,"note_refs"?: Json | null,"note_schema_version"?: number | null,"passage_id"?: string,"revision"?: number,"source_id"?: string | null,"surah"?: number | null,"translation"?: string,"transliteration"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "passage_versions_collection_key_fkey"
      columns: ["collection_key"]
isOneToOne: false
      referencedRelation: "hadith_collections"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "passage_versions_passage_id_kind_fkey"
      columns: ["passage_id","kind"]
isOneToOne: false
      referencedRelation: "passages"
      referencedColumns: ["id","kind"]
    },{
      foreignKeyName: "passage_versions_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "passage_versions_surah_fkey"
      columns: ["surah"]
isOneToOne: false
      referencedRelation: "quran_surahs"
      referencedColumns: ["number"]
    }
                  ]
                },"passages": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"current_revision": number | null,"id": string,"kind": string,"readiness": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string,"kind": string,"readiness"?: string,"slug": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string,"kind"?: string,"readiness"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"place_versions": {
                  Row: {
                    "approx_lat": number | null,"approx_lon": number | null,"created_at": string,"name": string,"original_script_name": string | null,"place_id": string,"revision": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approx_lat"?: number | null,"approx_lon"?: number | null,"created_at"?: string,"name": string,"original_script_name"?: string | null,"place_id": string,"revision": number
                  }
                  Update: {
                    "approx_lat"?: number | null,"approx_lon"?: number | null,"created_at"?: string,"name"?: string,"original_script_name"?: string | null,"place_id"?: string,"revision"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "place_versions_place_id_fkey"
      columns: ["place_id"]
isOneToOne: false
      referencedRelation: "places"
      referencedColumns: ["id"]
    }
                  ]
                },"places": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"current_revision": number | null,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"quran_surahs": {
                  Row: {
                    "ayah_count": number,"name_ar": string,"name_en": string,"number": number,"revelation": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ayah_count": number,"name_ar": string,"name_en": string,"number": number,"revelation": string
                  }
                  Update: {
                    "ayah_count"?: number,"name_ar"?: string,"name_en"?: string,"number"?: number,"revelation"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reading_path_items": {
                  Row: {
                    "endpoint": string | null,"event_id": string,"item_id": string,"narrative": Json | null,"narrative_refs": Json | null,"narrative_schema_version": number | null,"path_id": string,"perspective_entity_id": string | null,"position": number,"revision": number
                  }
                  ComputedFields: never
                  Insert: {
                    "endpoint"?: string | null,"event_id": string,"item_id": string,"narrative"?: Json | null,"narrative_refs"?: Json | null,"narrative_schema_version"?: number | null,"path_id": string,"perspective_entity_id"?: string | null,"position": number,"revision": number
                  }
                  Update: {
                    "endpoint"?: string | null,"event_id"?: string,"item_id"?: string,"narrative"?: Json | null,"narrative_refs"?: Json | null,"narrative_schema_version"?: number | null,"path_id"?: string,"perspective_entity_id"?: string | null,"position"?: number,"revision"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "reading_path_items_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reading_path_items_path_id_revision_fkey"
      columns: ["path_id","revision"]
isOneToOne: false
      referencedRelation: "reading_path_versions"
      referencedColumns: ["path_id","revision"]
    },{
      foreignKeyName: "reading_path_items_perspective_entity_id_fkey"
      columns: ["perspective_entity_id"]
isOneToOne: false
      referencedRelation: "entities"
      referencedColumns: ["id"]
    }
                  ]
                },"reading_path_versions": {
                  Row: {
                    "created_at": string,"path_id": string,"perspective_entity_id": string | null,"revision": number,"summary": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"path_id": string,"perspective_entity_id"?: string | null,"revision": number,"summary"?: string | null,"title": string
                  }
                  Update: {
                    "created_at"?: string,"path_id"?: string,"perspective_entity_id"?: string | null,"revision"?: number,"summary"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reading_path_versions_path_id_fkey"
      columns: ["path_id"]
isOneToOne: false
      referencedRelation: "reading_paths"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reading_path_versions_perspective_entity_id_fkey"
      columns: ["perspective_entity_id"]
isOneToOne: false
      referencedRelation: "entities"
      referencedColumns: ["id"]
    }
                  ]
                },"reading_paths": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"current_revision": number | null,"id": string,"readiness": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string,"readiness"?: string,"slug": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string,"readiness"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"release_components": {
                  Row: {
                    "component_result_id": string,"release_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "component_result_id": string,"release_id": string
                  }
                  Update: {
                    "component_result_id"?: string,"release_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "release_components_component_result_id_fkey"
      columns: ["component_result_id"]
isOneToOne: false
      referencedRelation: "component_results"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "release_components_release_id_fkey"
      columns: ["release_id"]
isOneToOne: false
      referencedRelation: "releases"
      referencedColumns: ["id"]
    }
                  ]
                },"release_items": {
                  Row: {
                    "item_id": string,"item_type": string,"release_id": string,"revision": number
                  }
                  ComputedFields: never
                  Insert: {
                    "item_id": string,"item_type": string,"release_id": string,"revision": number
                  }
                  Update: {
                    "item_id"?: string,"item_type"?: string,"release_id"?: string,"revision"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "release_items_release_id_fkey"
      columns: ["release_id"]
isOneToOne: false
      referencedRelation: "releases"
      referencedColumns: ["id"]
    }
                  ]
                },"release_search_documents": {
                  Row: {
                    "body_search": string,"label": string,"name_search": string,"release_id": string,"target_id": string,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body_search"?: string,"label": string,"name_search": string,"release_id": string,"target_id": string,"target_type": string
                  }
                  Update: {
                    "body_search"?: string,"label"?: string,"name_search"?: string,"release_id"?: string,"target_id"?: string,"target_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "release_search_documents_release_id_fkey"
      columns: ["release_id"]
isOneToOne: false
      referencedRelation: "releases"
      referencedColumns: ["id"]
    }
                  ]
                },"releases": {
                  Row: {
                    "compiler_version": string,"conventions_version": string,"created_at": string,"id": string,"input_hash": string,"normalizer_version": string,"notes": string | null,"number": number | null,"parent_release_id": string | null,"published_at": string | null,"solver_version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "compiler_version": string,"conventions_version": string,"created_at"?: string,"id"?: string,"input_hash": string,"normalizer_version": string,"notes"?: string | null,"number"?: number | null,"parent_release_id"?: string | null,"published_at"?: string | null,"solver_version": string
                  }
                  Update: {
                    "compiler_version"?: string,"conventions_version"?: string,"created_at"?: string,"id"?: string,"input_hash"?: string,"normalizer_version"?: string,"notes"?: string | null,"number"?: number | null,"parent_release_id"?: string | null,"published_at"?: string | null,"solver_version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "releases_parent_release_id_fkey"
      columns: ["parent_release_id"]
isOneToOne: false
      referencedRelation: "releases"
      referencedColumns: ["id"]
    }
                  ]
                },"resolved_events": {
                  Row: {
                    "component_result_id": string,"definite_core": unknown,"end_bound_kind": string,"end_window": unknown,"event_id": string,"possible_extent": unknown,"start_bound_kind": string,"start_window": unknown
                  }
                  ComputedFields: never
                  Insert: {
                    "component_result_id": string,"definite_core": unknown,"end_bound_kind": string,"end_window": unknown,"event_id": string,"possible_extent": unknown,"start_bound_kind": string,"start_window": unknown
                  }
                  Update: {
                    "component_result_id"?: string,"definite_core"?: unknown,"end_bound_kind"?: string,"end_window"?: unknown,"event_id"?: string,"possible_extent"?: unknown,"start_bound_kind"?: string,"start_window"?: unknown
                  }
                  Relationships: [
                    {
      foreignKeyName: "resolved_events_component_result_id_fkey"
      columns: ["component_result_id"]
isOneToOne: false
      referencedRelation: "component_results"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resolved_events_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"rich_text_working_copies": {
                  Row: {
                    "base_revision": number | null,"doc": NonNullable<Json>,"field": string,"schema_version": number,"target_id": string,"target_type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_revision"?: number | null,"doc": NonNullable<Json>,"field": string,"schema_version": number,"target_id": string,"target_type": string,"updated_at"?: string
                  }
                  Update: {
                    "base_revision"?: number | null,"doc"?: NonNullable<Json>,"field"?: string,"schema_version"?: number,"target_id"?: string,"target_type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"roles": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"is_builtin": boolean,"key": string,"label": string,"label_ar": string | null,"timing_property": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"is_builtin"?: boolean,"key": string,"label": string,"label_ar"?: string | null,"timing_property": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"is_builtin"?: boolean,"key"?: string,"label"?: string,"label_ar"?: string | null,"timing_property"?: string
                  }
                  Relationships: [
                    
                  ]
                },"site_state": {
                  Row: {
                    "current_release_id": string | null,"singleton": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "current_release_id"?: string | null,"singleton"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "current_release_id"?: string | null,"singleton"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_state_current_release_id_fkey"
      columns: ["current_release_id"]
isOneToOne: false
      referencedRelation: "releases"
      referencedColumns: ["id"]
    }
                  ]
                },"source_links": {
                  Row: {
                    "created_at": string,"locator": string | null,"source_id": string,"target_id": string,"target_revision": number,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"locator"?: string | null,"source_id": string,"target_id": string,"target_revision": number,"target_type": string
                  }
                  Update: {
                    "created_at"?: string,"locator"?: string | null,"source_id"?: string,"target_id"?: string,"target_revision"?: number,"target_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "source_links_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["id"]
    }
                  ]
                },"source_versions": {
                  Row: {
                    "asset_id": string | null,"author": string | null,"created_at": string,"kind": string,"locator": string | null,"note": string | null,"revision": number,"source_id": string,"title": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id"?: string | null,"author"?: string | null,"created_at"?: string,"kind": string,"locator"?: string | null,"note"?: string | null,"revision": number,"source_id": string,"title": string,"url"?: string | null
                  }
                  Update: {
                    "asset_id"?: string | null,"author"?: string | null,"created_at"?: string,"kind"?: string,"locator"?: string | null,"note"?: string | null,"revision"?: number,"source_id"?: string,"title"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "source_versions_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "source_versions_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["id"]
    }
                  ]
                },"sources": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"current_revision": number | null,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"timing_rule_versions": {
                  Row: {
                    "created_at": string,"definition": NonNullable<Json>,"definition_schema_version": number,"event_a_endpoint": string | null,"event_a_id": string,"event_b_endpoint": string | null,"event_b_id": string | null,"kind": string,"normalization_policy_version": string | null,"normalization_state": string,"original_text": string | null,"revision": number,"rule_id": string,"source_calendar": string | null,"source_precision": string | null,"year_count_form": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"definition": NonNullable<Json>,"definition_schema_version": number,"event_a_endpoint"?: string | null,"event_a_id": string,"event_b_endpoint"?: string | null,"event_b_id"?: string | null,"kind": string,"normalization_policy_version"?: string | null,"normalization_state": string,"original_text"?: string | null,"revision": number,"rule_id": string,"source_calendar"?: string | null,"source_precision"?: string | null,"year_count_form"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"definition"?: NonNullable<Json>,"definition_schema_version"?: number,"event_a_endpoint"?: string | null,"event_a_id"?: string,"event_b_endpoint"?: string | null,"event_b_id"?: string | null,"kind"?: string,"normalization_policy_version"?: string | null,"normalization_state"?: string,"original_text"?: string | null,"revision"?: number,"rule_id"?: string,"source_calendar"?: string | null,"source_precision"?: string | null,"year_count_form"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "timing_rule_versions_event_a_id_fkey"
      columns: ["event_a_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "timing_rule_versions_event_b_id_fkey"
      columns: ["event_b_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "timing_rule_versions_rule_id_fkey"
      columns: ["rule_id"]
isOneToOne: false
      referencedRelation: "timing_rules"
      referencedColumns: ["id"]
    }
                  ]
                },"timing_rules": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"current_revision": number | null,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"current_revision"?: number | null,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"workspace_edits": {
                  Row: {
                    "changed_records": NonNullable<Json>,"created_at": string,"id": string,"readiness_changes": NonNullable<Json>,"summary": string,"undoes_edit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_records"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"readiness_changes"?: NonNullable<Json>,"summary": string,"undoes_edit_id"?: string | null
                  }
                  Update: {
                    "changed_records"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"readiness_changes"?: NonNullable<Json>,"summary"?: string,"undoes_edit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "workspace_edits_undoes_edit_id_fkey"
      columns: ["undoes_edit_id"]
isOneToOne: true
      referencedRelation: "workspace_edits"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "advance_site_state":
{ Args: { "p_operation_id": string; "p_release_id": string; "p_report": Json }; Returns: Json
                           },
"is_author":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"tw_apply_workspace_edit":
{ Args: { "p_edit": Json }; Returns: string
                           },
"tw_author_aal_ok":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"tw_bound_kind":
{ Args: { "r": unknown }; Returns: string
                           },
"tw_current_entity_versions":
{ Args: { "p_ids": string[] }; Returns: { "about": Json | null; "about_refs": Json | null; "about_schema_version": number | null; "aliases": (string)[]; "avatar_key": string | null; "created_at": string; "display_name": string; "entity_id": string; "honorific_key": string | null; "imagery_policy": string; "is_ongoing": boolean; "name_search": string; "names": NonNullable<Json>; "revision": number; "summary": string | null }[]
                           },
"tw_current_event_versions":
{ Args: { "p_ids": string[] }; Returns: { "body": Json | null; "body_refs": Json | null; "body_schema_version": number | null; "created_at": string; "display_class": string; "event_id": string; "kind": string; "look": string; "place_id": string | null; "revision": number; "summary": string | null; "title": string; "title_ar": string | null; "title_search": string }[]
                           },
"tw_current_featured_comparison_versions":
{ Args: { "p_ids": string[] }; Returns: { "created_at": string; "display_calendars": (string)[]; "entity_ids": (string)[]; "featured_comparison_id": string; "mode": string; "revision": number; "summary": string | null; "title": string; "view_window": unknown }[]
                           },
"tw_current_participation_versions":
{ Args: { "p_ids": string[] }; Returns: { "created_at": string; "editorial_order": number; "entity_id": string; "event_id": string; "headline": string | null; "implied_rules_enabled": boolean; "narrative": Json | null; "narrative_refs": Json | null; "narrative_schema_version": number | null; "narrative_text": string | null; "participation_id": string; "revision": number; "role_key": string; "role_label": string | null }[]
                           },
"tw_current_passage_versions":
{ Args: { "p_ids": string[] }; Returns: { "arabic": string; "collection_key": string | null; "created_at": string; "era_key": string | null; "first_ayah": number | null; "hadith_number": number | null; "kind": string; "last_ayah": number | null; "note": Json | null; "note_refs": Json | null; "note_schema_version": number | null; "passage_id": string; "revision": number; "source_id": string | null; "surah": number | null; "translation": string; "transliteration": string | null }[]
                           },
"tw_current_place_versions":
{ Args: { "p_ids": string[] }; Returns: { "approx_lat": number | null; "approx_lon": number | null; "created_at": string; "name": string; "original_script_name": string | null; "place_id": string; "revision": number }[]
                           },
"tw_current_reading_path_versions":
{ Args: { "p_ids": string[] }; Returns: { "created_at": string; "path_id": string; "perspective_entity_id": string | null; "revision": number; "summary": string | null; "title": string }[]
                           },
"tw_current_source_versions":
{ Args: { "p_ids": string[] }; Returns: { "asset_id": string | null; "author": string | null; "created_at": string; "kind": string; "locator": string | null; "note": string | null; "revision": number; "source_id": string; "title": string; "url": string | null }[]
                           },
"tw_current_timing_rule_versions":
{ Args: { "p_ids": string[] }; Returns: { "created_at": string; "definition": NonNullable<Json>; "definition_schema_version": number; "event_a_endpoint": string | null; "event_a_id": string; "event_b_endpoint": string | null; "event_b_id": string | null; "kind": string; "normalization_policy_version": string | null; "normalization_state": string; "original_text": string | null; "revision": number; "rule_id": string; "source_calendar": string | null; "source_precision": string | null; "year_count_form": string | null }[]
                           },
"tw_delete_entity":
{ Args: { "p_entity_id": string }; Returns: undefined
                           },
"tw_numrange_finite":
{ Args: { "r": unknown }; Returns: boolean
                           },
"tw_prune_release":
{ Args: { "p_release_id": string }; Returns: Json
                           },
"tw_released_asset":
{ Args: { "p_asset_id": string; "p_release_id": string }; Returns: { "content_hash": string; "media_type": string; "storage_key": string }[]
                           },
"tw_released_events":
{ Args: { "p_display_class": string; "p_release_id": string }; Returns: { "event_id": string; "revision": number }[]
                           },
"tw_released_participant_counts":
{ Args: { "p_event_id": string; "p_exclude_entity_id"?: string; "p_release_id": string }; Returns: { "entity_type": string; "first_order": number; "n": number; "role_key": string }[]
                           },
"tw_released_participants":
{ Args: { "p_after_entity_id"?: string; "p_after_order"?: number; "p_after_participation_id"?: string; "p_event_id": string; "p_exclude_entity_id"?: string; "p_limit": number; "p_query"?: string; "p_release_id": string; "p_role_key"?: string }; Returns: { "editorial_order": number; "entity_id": string; "event_id": string; "headline": string | null; "participation_id": string; "revision": number; "role_key": string; "role_label": string | null; "total": number }[]
                           },
"tw_released_participations":
{ Args: { "p_entity_ids": string[]; "p_event_id"?: string; "p_release_id": string }; Returns: { "editorial_order": number; "entity_id": string; "event_id": string; "headline": string | null; "implied_rules_enabled": boolean; "participation_id": string; "revision": number; "role_key": string; "role_label": string | null }[]
                           },
"tw_released_passage_links":
{ Args: { "p_event_ids"?: string[]; "p_passage_ids"?: string[]; "p_release_id": string }; Returns: { "event_id": string; "note": string | null; "passage_id": string; "relation": string }[]
                           },
"tw_released_passages":
{ Args: { "p_collection_key"?: string; "p_kind"?: string; "p_passage_ids"?: string[]; "p_release_id": string; "p_surah"?: number }; Returns: { "arabic": string; "collection_key": string | null; "era_key": string | null; "first_ayah": number | null; "hadith_number": number | null; "kind": string; "last_ayah": number | null; "passage_id": string; "revision": number; "slug": string; "source_id": string | null; "surah": number | null; "translation": string; "transliteration": string | null }[]
                           },
"tw_released_sub_events":
{ Args: { "p_event_id": string; "p_release_id": string }; Returns: { "event_id": string }[]
                           },
"tw_released_surah_counts":
{ Args: { "p_release_id": string }; Returns: { "n": number; "surah": number }[]
                           },
"tw_write_component_result":
{ Args: { "p_result": Json }; Returns: string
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
  "public": {
          Enums: {
            
          }
        }
} as const
