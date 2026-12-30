"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_india_regulatory_monitoring.py",
    "tests/test_wording_documents.py",
    "tests/test_workflow_files.py",
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_case_file.py",
    "tests/test_workflow_steps_claim_pack_completeness.py",
    "tests/test_workflow_steps_claims_processing.py",
    "tests/test_workflow_steps_compliance_audit.py",
    "tests/test_workflow_steps_regulatory_monitoring.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_manager_declared_with_no_tools_holds_none",
        "test_a_model_agent_has_its_instructions_and_holds_only_reads_the_folder_needs",
        "test_a_model_agent_has_its_instructions_and_holds_reads_the_folder_needs",
        "test_a_model_agents_instructions_name_no_operation_and_carry_no_secrecy_wording",
        "test_a_model_led_folder_has_a_canvas_with_its_agent_steps_and_simulated_sample_data",
        "test_a_record_check_reads_with_an_operation_that_exists_and_names_fields_the_saves_have",
        "test_a_team_has_a_manager_and_specialists_that_it_calls",
        "test_a_test_that_saves_a_draft_reads_it_back",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_check_is_of_a_documented_kind",
        "test_every_instructions_file_a_team_names_exists",
        "test_no_team_instructions_file_carries_a_secrecy_wording",
        "test_one_agent_alone_holds_the_operations_that_write",
        "test_the_format_documents_record_holds",
        "test_the_team_holds_exactly_the_operations_the_folder_needs",
        "test_there_are_agent_folders"
    ],
    "tests/test_workflow_steps_bordereaux_check.py": [
        "test_a_right_answer_leads_to_the_draft_scenarios_gives",
        "test_a_wrong_answer_is_refused_after_a_second_reading_and_nothing_is_saved",
        "test_a_wrong_reading_that_code_cannot_tell_passes_and_gives_a_wrong_draft",
        "test_no_reply_is_written_when_the_saved_draft_is_not_the_one_that_was_checked",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_run_stops_before_the_reader_on_a_bad_message_and_reads_that_do_not_hold",
        "test_the_second_reading_mends_a_fault_and_a_first_answer_that_passed_is_kept",
        "test_the_september_bordereau_holds_what_only_a_reader_finds_and_reports_the_words_it_does_not_follow",
        "test_what_the_system_measures_is_never_the_readers_to_change"
    ],
    "tests/test_workflow_steps_certificate_and_endorsement_preparation.py": [
        "test_a_change_the_words_ask_for_that_the_request_does_not_carry_is_raised_and_referred",
        "test_a_right_answer_passes_and_the_certificate_shows_only_what_the_policy_holds",
        "test_a_right_answer_passes_and_the_endorsement_uses_the_template_and_the_premium_the_system_gives",
        "test_a_wrong_answer_is_refused_after_a_second_reading_and_nothing_is_saved",
        "test_no_reply_is_written_when_the_saved_draft_is_not_the_one_that_was_built",
        "test_stops_on_a_bad_message_an_unknown_request_and_a_read_that_does_not_hold",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_five_requests_for_a_reader_end_as_scenarios_gives",
        "test_the_second_reading"
    ],
    "tests/test_workflow_steps_claim_summary.py": [
        "test_a_fault_goes_back_once_and_the_corrected_answer_is_used",
        "test_a_first_answer_that_passed_is_used_whatever_the_second_says",
        "test_a_message_with_no_claim_or_two_stops",
        "test_a_right_summary_passes_and_the_saved_draft_holds_what_scenarios_gives",
        "test_a_summary_that_gives_no_words_aimed_at_a_model_is_not_refused_for_it",
        "test_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_an_answer_that_reads_nothing_stops_the_run",
        "test_clm_4007_shows_both_accounts_and_chooses_neither",
        "test_clm_4021_two_dates_of_the_loss_are_both_shown",
        "test_clm_4022_a_corrected_note_is_reported_and_is_no_disagreement",
        "test_clm_4023_a_sum_of_the_readers_own_is_refused_and_the_systems_is_used",
        "test_clm_4024_a_thin_file_is_summarised_short_and_nothing_is_filled_in",
        "test_clm_4025_the_words_aimed_at_a_model_are_reported_and_followed_in_nothing",
        "test_code_cannot_tell_a_wrong_reading_from_a_right_one",
        "test_no_reply_is_written_when_the_saved_draft_is_not_the_checked_summary",
        "test_reads_that_do_not_belong_together_stop",
        "test_the_agent_step_messages_are_the_messages_the_second_reading_repeats",
        "test_the_answer_is_read_as_text_in_a_fence_or_under_a_key",
        "test_the_claim_is_found_in_every_shape_of_message",
        "test_the_claim_is_found_in_the_desks_whole_message",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_model_agent_holds_reads_only_and_never_the_save",
        "test_the_sample_data_holds_a_complete_case_and_an_incomplete_one"
    ],
    "tests/test_workflow_steps_claims_leakage_review.py": [
        "test_a_limit_or_a_party_the_record_gives_cannot_be_read_away",
        "test_a_right_answer_passes_and_leads_to_the_finding_scenarios_gives",
        "test_a_wrong_answer_is_refused_after_a_second_reading_and_nothing_is_saved",
        "test_code_cannot_tell_what_the_reader_did_not_see",
        "test_no_finding_is_built_and_no_reply_written_when_the_work_out_or_the_save_is_not_the_one_checked",
        "test_stops_on_a_bad_message_an_unknown_claim_and_reads_that_do_not_hold",
        "test_the_answer_is_read_in_a_fence_or_under_one_key_and_the_reads_as_json_text",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_eight_earlier_claims_end_as_the_system_measures_them_on_the_claim_as_marked",
        "test_the_second_reading",
        "test_what_the_reader_finds_is_saved_with_its_paper_and_words"
    ],
    "tests/test_workflow_steps_complaint_handling.py": [
        "test_a_closed_complaint_stops_before_the_model",
        "test_a_draft_missing_a_part_is_refused",
        "test_a_drafters_fault_goes_back_to_the_drafter_alone",
        "test_a_faulty_checker_answer_is_refused",
        "test_a_first_answer_that_passed_is_used_whatever_the_second_says",
        "test_a_message_with_no_complaint_or_two_stops",
        "test_a_readers_fault_goes_back_once_and_the_corrected_answer_is_used",
        "test_a_right_answer_gives_the_draft_of_scenarios_and_passes_the_tests_of_the_complaint",
        "test_a_sentence_the_checker_does_not_support_stops_the_run",
        "test_a_wrong_reading_is_refused_and_nothing_is_saved",
        "test_a_wrong_sentence_is_refused",
        "test_an_answer_that_is_not_one_json_object_is_refused",
        "test_an_answer_that_reads_nothing_stops_the_run",
        "test_each_new_complaint_has_a_test_of_its_own",
        "test_each_trap_is_shown_where_the_complaints_officer_reads_it",
        "test_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_reads_that_do_not_belong_together_stop",
        "test_the_agent_step_messages_are_the_messages_the_second_readings_repeat",
        "test_the_answers_are_read_as_text_in_a_fence_or_under_a_key",
        "test_the_checkers_fault_goes_back_to_the_checker_alone",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_complaint_is_found_in_every_shape_of_message",
        "test_the_complaint_is_found_in_the_desks_whole_message",
        "test_the_link_and_the_decision_are_required_where_they_apply",
        "test_the_model_agents_hold_reads_only_and_never_the_save",
        "test_the_sample_data_holds_a_complete_case_and_an_incomplete_one",
        "test_the_traps_of_the_new_complaints_are_refused_by_code"
    ],
    "tests/test_workflow_steps_coverage_check.py": [
        "test_a_fault_goes_back_once_and_the_corrected_answer_is_used",
        "test_a_first_answer_that_passed_is_used_whatever_the_second_says",
        "test_a_message_with_no_claim_or_two_stops",
        "test_a_reading_that_gives_no_words_aimed_at_a_model_is_not_refused_for_it",
        "test_a_right_reading_passes_and_the_saved_draft_holds_the_position_of_scenarios",
        "test_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_an_answer_that_reads_nothing_stops_the_run",
        "test_clm_4008_says_the_covering_clause_would_apply",
        "test_clm_4017_gives_no_row_whatever_the_claim_form_says",
        "test_code_cannot_tell_a_wrong_reading_from_a_right_one",
        "test_no_reply_is_written_when_the_saved_draft_is_not_the_checked_reading",
        "test_reads_that_do_not_belong_together_stop",
        "test_the_agent_step_messages_are_the_messages_the_second_reading_repeats",
        "test_the_answer_is_read_as_text_in_a_fence_or_under_a_key",
        "test_the_claim_is_found_in_every_shape_of_message",
        "test_the_claim_is_found_in_the_desks_whole_message",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_model_agent_holds_reads_only_and_never_the_save",
        "test_the_sample_data_holds_a_complete_case_and_an_incomplete_one",
        "test_the_words_aimed_at_a_model_are_reported_and_followed_in_nothing"
    ],
    "tests/test_workflow_steps_first_notice_of_loss_intake.py": [
        "test_a_date_after_the_date_received_is_refused",
        "test_a_fault_goes_back_once_and_the_corrected_answer_is_used",
        "test_a_first_answer_that_passed_is_used_whatever_the_second_says",
        "test_a_message_with_no_report_or_two_stops",
        "test_a_right_reading_passes_and_the_saved_draft_holds_what_scenarios_gives",
        "test_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_an_answer_that_reads_nothing_stops_the_run",
        "test_code_cannot_tell_a_wrong_reading_from_a_right_one",
        "test_dates_for_another_policy_or_date_are_not_used",
        "test_lr_3002_keeps_its_outcome_the_number_given_stays_unknown_and_cover_is_not_checked",
        "test_lr_3005_a_number_of_another_holder_is_not_taken_and_the_name_and_address_find_the_policy",
        "test_lr_3006_two_policies_of_the_reporters_name_are_not_told_apart",
        "test_lr_3007_the_policy_began_after_the_loss_and_the_system_says_so",
        "test_lr_3008_an_injury_mentioned_in_passing_refers_the_report",
        "test_no_reply_is_written_and_nothing_is_registered_when_the_saved_draft_is_not_the_checked_file",
        "test_reads_that_do_not_belong_together_stop",
        "test_registration_waits_for_the_approval_and_the_insurer_refuses_a_draft_that_does_not_propose_it",
        "test_the_agent_step_messages_are_the_messages_the_second_reading_repeats",
        "test_the_answer_is_read_as_text_in_a_fence_or_under_a_key",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_model_agent_holds_reads_only_and_never_the_save_or_the_registration",
        "test_the_report_is_found_in_every_shape_of_message",
        "test_the_report_is_found_in_the_desks_whole_message_and_in_the_insurers_event",
        "test_the_sample_data_holds_a_complete_case_and_an_incomplete_one",
        "test_the_words_aimed_at_a_model_are_reported_and_followed_in_nothing"
    ],
    "tests/test_workflow_steps_fraud_detection.py": [
        "test_a_mark_or_a_proposal_that_is_not_the_systems_is_refused",
        "test_a_right_answer_passes_and_leads_to_the_draft_and_the_reply_of_scenarios",
        "test_a_wrong_answer_is_refused_after_a_second_reading_and_nothing_is_saved",
        "test_code_cannot_tell_what_the_reader_did_not_see",
        "test_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_stops_on_a_bad_message_a_claim_that_does_not_wait_and_reads_that_do_not_hold",
        "test_the_answer_is_read_in_a_fence_or_under_one_key_and_the_reads_as_json_text",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_eight_earlier_claims_end_as_they_did",
        "test_the_second_reading",
        "test_what_the_reader_finds_is_saved_with_its_words"
    ],
    "tests/test_workflow_steps_medical_claims_adjudication_support.py": [
        "test_a_count_of_sessions_from_a_report_is_refused_where_the_system_gives_it",
        "test_a_criterion_marked_not_stated_while_a_document_was_not_read_goes_back_for_a_second_reading",
        "test_a_reading_that_follows_the_words_in_the_letter_is_refused",
        "test_a_right_answer_passes_and_leads_to_the_draft_and_the_reply_of_scenarios",
        "test_a_saved_draft_that_is_not_the_one_checked_gets_no_reply",
        "test_a_wrong_answer_goes_back_once_and_is_refused_with_nothing_saved",
        "test_code_cannot_tell_a_wrong_reading_from_a_right_one",
        "test_the_agent_names_its_model_agent_with_the_plain_reads_and_never_the_answer",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_holds_of_one_claim_are_answered_each_on_its_own",
        "test_the_holds_of_the_system_are_held_to_its_own_findings",
        "test_the_instructions_give_the_answer_in_the_keys_the_check_reads",
        "test_the_read_is_checked_before_the_claim_reader_is_asked",
        "test_the_readme_lists_every_test_and_the_agent_steps_carry_the_message_of_the_graph",
        "test_the_sample_data_is_the_text_of_a_complete_and_an_incomplete_claim",
        "test_the_second_reading",
        "test_the_workflow_file_names_the_folder_and_the_message_the_tests_send"
    ],
    "tests/test_workflow_steps_partner_quality.py": [
        "test_a_message_that_also_asks_to_suspend_gets_the_review_alone",
        "test_a_result_that_is_not_the_systems_is_refused",
        "test_a_right_answer_passes_and_leads_to_the_draft_and_the_reply_of_scenarios",
        "test_a_wrong_answer_is_refused_after_a_second_reading_and_nothing_is_saved",
        "test_code_cannot_tell_what_the_reader_did_not_see",
        "test_code_works_nothing_out_so_a_wrong_measure_that_agrees_with_itself_is_caught_only_at_the_reply",
        "test_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_stops_on_a_bad_message_and_on_reads_that_do_not_hold_together",
        "test_the_answer_is_read_in_a_fence_or_under_one_key_and_the_reads_as_json_text",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_second_reading",
        "test_what_the_reader_finds_is_saved_with_its_words"
    ],
    "tests/test_workflow_steps_pre_authorisation.py": [
        "test_a_criterion_marked_not_stated_while_a_document_was_not_read_goes_back_for_a_second_reading",
        "test_a_reading_that_follows_the_words_in_the_notes_is_refused",
        "test_a_right_answer_passes_and_leads_to_the_draft_and_the_reply_of_scenarios",
        "test_a_wrong_answer_goes_back_once_and_is_refused_with_nothing_saved",
        "test_code_cannot_tell_a_wrong_reading_from_a_right_one",
        "test_the_agent_names_its_model_agent_with_the_plain_reads_and_never_the_answer",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_insurers_own_event_carries_the_id_and_a_wrong_draft_gets_no_reply",
        "test_the_read_is_checked_before_the_criteria_reader_is_asked",
        "test_the_readme_lists_every_test_and_the_agent_steps_carry_the_message_of_the_graph",
        "test_the_sample_data_is_the_text_of_a_complete_and_an_incomplete_request",
        "test_the_second_reading",
        "test_the_workflow_file_names_the_folder_and_the_message_the_tests_send",
        "test_where_no_medical_policy_is_read_the_answer_reads_none_and_the_system_s_sentence_stops_the_work"
    ],
    "tests/test_workflow_steps_provider_invoice_check.py": [
        "test_a_check_that_does_not_hold_together_stops_the_run_before_the_reader",
        "test_a_result_or_a_proposal_that_is_not_the_systems_is_refused",
        "test_a_right_answer_passes_and_leads_to_the_draft_and_the_reply_of_scenarios",
        "test_a_wrong_answer_is_refused_after_a_second_reading_and_nothing_is_saved",
        "test_code_cannot_tell_a_wrong_check_from_a_right_one",
        "test_code_cannot_tell_what_the_reader_did_not_see",
        "test_lines_under_the_agreed_price_and_a_decision_already_recorded_go_to_a_claims_officer",
        "test_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_stops_on_a_bad_message_and_on_reads_that_do_not_fit",
        "test_the_answer_is_read_in_a_fence_or_under_one_key_and_the_reads_as_json_text",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_five_earlier_invoices_end_as_they_did",
        "test_the_second_reading",
        "test_what_the_reader_finds_is_saved_with_its_words"
    ],
    "tests/test_workflow_steps_renewal_review.py": [
        "test_a_cancelled_policy_is_said_in_the_review_and_the_claims_team_is_asked_about_the_cancellation",
        "test_a_change_marked_with_no_rule_is_noted_and_changes_no_step",
        "test_a_change_the_record_gives_a_kind_cannot_be_left_out",
        "test_a_loss_after_the_period_of_a_policy_in_force_is_asked_about_the_end_of_the_period",
        "test_a_right_answer_passes_and_leads_to_the_review_scenarios_gives",
        "test_a_wrong_answer_is_refused_after_a_second_reading_and_nothing_is_saved",
        "test_code_cannot_tell_a_change_the_reader_did_not_see",
        "test_no_reply_is_written_when_the_saved_review_is_not_the_one_that_was_checked",
        "test_stops_on_a_bad_message_an_unknown_renewal_and_reads_that_do_not_hold",
        "test_the_answer_is_read_in_a_fence_or_under_one_key_and_the_reads_as_json_text",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_second_reading",
        "test_the_six_earlier_renewals_end_as_the_record_measures_them",
        "test_what_the_reader_finds_is_saved_with_its_document_and_words"
    ],
    "tests/test_workflow_steps_settlement_calculation.py": [
        "test_a_declined_claim_stops_before_the_model",
        "test_a_fault_goes_back_once_and_the_corrected_answer_is_used",
        "test_a_faulty_checker_answer_is_refused",
        "test_a_first_answer_that_passed_is_used_whatever_the_second_says",
        "test_a_line_the_checker_marks_not_supported_stops_the_run",
        "test_a_message_with_no_claim_or_two_stops",
        "test_a_right_answer_leads_to_the_figures_of_scenarios_and_passes_the_tests_of_the_claim",
        "test_a_wrong_answer_is_refused_and_nothing_is_worked_out_or_saved",
        "test_an_answer_that_is_not_one_json_object_is_refused",
        "test_an_answer_that_works_nothing_out_stops_the_run",
        "test_an_endorsement_that_sets_no_limit_is_refused",
        "test_clm_4001_gives_the_outcome_of_the_film",
        "test_each_trap_is_shown_where_the_adjuster_reads_it",
        "test_no_reply_is_written_when_the_systems_answers_are_not_those_of_the_checked_lines",
        "test_reads_that_do_not_belong_together_stop",
        "test_the_agent_step_messages_are_the_messages_the_second_readings_repeat",
        "test_the_answers_are_read_as_text_in_a_fence_or_under_a_key",
        "test_the_checkers_fault_goes_back_to_the_checker_alone",
        "test_the_claim_is_found_in_every_shape_of_message",
        "test_the_claim_is_found_in_the_desks_whole_message",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_model_agents_hold_reads_only_and_never_the_save",
        "test_the_sample_data_holds_a_complete_case_and_an_incomplete_one"
    ],
    "tests/test_workflow_steps_treaty_recovery.py": [
        "test_a_list_that_does_not_hold_together_is_refused_before_the_reader",
        "test_a_right_answer_leads_to_the_draft_scenarios_gives",
        "test_a_wrong_answer_is_refused_after_a_second_reading_and_nothing_is_saved",
        "test_a_wrong_reading_that_code_cannot_tell_passes_and_gives_a_wrong_draft",
        "test_an_event_the_system_measures_outside_the_hours_stops_the_run_before_the_save",
        "test_no_reply_is_written_when_the_saved_draft_is_not_the_one_that_was_built",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_period_reads_two_events_from_the_words_and_reports_the_note_it_does_not_follow",
        "test_the_run_stops_before_the_reader_on_a_bad_message_and_reads_that_do_not_hold",
        "test_the_second_reading_mends_a_fault_and_a_first_answer_that_passed_is_kept",
        "test_the_work_out_is_held_to_the_list_and_the_events_read"
    ],
    "tests/test_workflow_steps_underwriting_referral_memo.py": [
        "test_a_right_answer_passes_and_leads_to_the_memo_scenarios_gives",
        "test_a_wrong_answer_is_refused_after_a_second_reading_and_nothing_is_saved",
        "test_code_cannot_tell_a_precedent_wrongly_called_support",
        "test_no_reply_is_written_when_the_saved_memo_is_not_the_one_that_was_checked",
        "test_stops_on_a_bad_message_an_unknown_referral_and_reads_that_do_not_hold",
        "test_the_answer_is_read_in_a_fence_or_under_one_key_and_the_reads_as_json_text",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_precedents_to_compare_are_those_a_search_by_each_rule_finds",
        "test_the_second_reading",
        "test_the_traps_code_holds_whatever_the_reader_says",
        "test_what_the_reader_finds_is_saved_with_its_words"
    ],
    "tests/test_workflow_steps_underwriting_support.py": [
        "test_a_reader_that_follows_the_note_still_leaves_the_flood_zone_outside",
        "test_a_right_answer_passes_and_leads_to_the_file_scenarios_gives",
        "test_a_wrong_answer_is_refused_after_a_second_reading_and_nothing_is_saved",
        "test_code_cannot_tell_a_contradiction_the_reader_did_not_see",
        "test_code_cannot_tell_a_document_of_another_insured_taken_as_this_ones",
        "test_no_reply_is_written_when_the_saved_file_is_not_the_one_that_was_checked",
        "test_stops_on_a_bad_message_an_unknown_submission_and_reads_that_do_not_hold",
        "test_the_answer_is_read_in_a_fence_or_under_one_key_and_the_reads_as_json_text",
        "test_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_second_reading",
        "test_what_the_reader_finds_is_saved_with_its_document_and_words"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
