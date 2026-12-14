-- =============================================================================
-- Migration 004: Realtime Setup
-- Enable Supabase Realtime publication on monitored operational entities
-- =============================================================================

-- Ensure replica identity allows full row payload on updates
ALTER TABLE public.alerts REPLICA IDENTITY FULL;
ALTER TABLE public.devices REPLICA IDENTITY FULL;
ALTER TABLE public.gates REPLICA IDENTITY FULL;

-- Add tables to the supabase_realtime publication
-- Supabase enforces RLS policies on realtime postgres_changes for authenticated clients
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'alerts'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.alerts;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'devices'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.devices;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'gates'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.gates;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Publication supabase_realtime not present or already configured: %', SQLERRM;
END;
$$;

